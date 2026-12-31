<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\User;
use App\Services\NumberingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use LogicException;
use Tests\TestCase;

class FinancialApiTest extends TestCase
{
    use RefreshDatabase;

    private function user(Role $role, bool $active = true): User
    {
        $u = new User([
            'name' => ucfirst($role->value),
            'email' => $role->value.($active ? '' : '.inactive').'@primealuminium.lk',
            'password' => 'Password#2026',
        ]);
        $u->forceFill(['role' => $role, 'is_active' => $active])->save();

        return $u;
    }

    /** @return array{0: \App\Models\Project, 1: Invoice} project + invoice of LKR 100,000.00 */
    private function createProjectAndInvoice(string $issueDate = '2026-01-10'): array
    {
        $n = app(NumberingService::class);
        $c = Customer::create(['name' => 'Ceylon Hospitality (Pvt) Ltd']);
        $p = $n->createProject(['customer_id' => $c->id, 'title' => 'Curtain Wall']);
        $q = $n->createQuotation($p, ['issue_date' => $issueDate, 'status' => 'approved'], [
            ['description' => 'Curtain wall unit', 'qty' => '10.00', 'rate' => '10000.00'],
        ]);
        $p->update(['total_value' => $q->total_amount]);

        return [$p, $n->convertToInvoice($q)];
    }

    private function pay(Invoice $i, string $amount, string $milestone = 'custom')
    {
        return $this->postJson('/api/v1/payments', [
            'project_id' => $i->project_id,
            'invoice_id' => $i->id,
            'milestone_type' => $milestone,
            'amount' => $amount,
            'payment_date' => now()->toDateString(),
            'payment_method' => 'cash',
        ]);
    }

    public function test_quotation_qt_2026_001_converts_to_invoice_inv_2026_001_with_matching_sequence(): void
    {
        $owner = $this->user(Role::Owner);
        $this->actingAs($owner, 'web');

        $customer = Customer::create(['name' => 'Southern Heights']);
        $project = app(NumberingService::class)->createProject([
            'customer_id' => $customer->id,
            'title' => 'Balcony Railings',
        ]);

        // Create itemized quotation via API (server computes total: 5 * 50000 = 250000.00)
        $quoteRes = $this->postJson('/api/v1/quotations', [
            'project_id' => $project->id,
            'issue_date' => '2026-02-15',
            'valid_until' => '2026-03-15',
            'is_external_word' => false,
            'status' => 'sent',
            'items' => [
                ['dwg_no' => 'BR-01', 'area' => 'L1', 'description' => 'Handrail', 'unit' => 'lm', 'qty' => '5.00', 'rate' => '50000.00'],
            ],
        ])->assertCreated();

        $quoteId = $quoteRes->json('data.id');
        $quoteRes->assertJsonPath('data.quote_number', 'QT-2026-001')
            ->assertJsonPath('data.sequence_no', 1)
            ->assertJsonPath('data.total_amount', '250000.00');

        // Convert to invoice: preserves exact sequence_no (INV-2026-001), approves quote, confirms project
        $invRes = $this->postJson("/api/v1/quotations/{$quoteId}/convert-to-invoice", [
            'issue_date' => '2026-02-20',
            'due_date' => '2026-03-22',
        ])->assertCreated();

        $invRes->assertJsonPath('data.invoice_number', 'INV-2026-001')
            ->assertJsonPath('data.sequence_no', 1)
            ->assertJsonPath('data.total_amount', '250000.00')
            ->assertJsonPath('data.status', 'unpaid');

        $this->assertSame('confirmed', $project->fresh()->status);
        $this->assertSame('250000.00', (string) $project->fresh()->total_value);

        // Second conversion must be rejected (1:1 quotation -> invoice integrity)
        $this->postJson("/api/v1/quotations/{$quoteId}/convert-to-invoice")->assertStatus(422);
    }

    public function test_external_word_mode_quotation_and_validation(): void
    {
        $estimator = $this->user(Role::Estimator);
        $this->actingAs($estimator, 'web');

        $customer = Customer::create(['name' => 'Mr. Nimal Perera']);
        $project = app(NumberingService::class)->createProject([
            'customer_id' => $customer->id,
            'title' => 'Residential Sliding Doors',
        ]);

        // Word mode works with lump-sum total_amount + scope_summary
        $this->postJson('/api/v1/quotations', [
            'project_id' => $project->id,
            'issue_date' => '2026-03-01',
            'is_external_word' => true,
            'total_amount' => '450000.00',
            'scope_summary' => 'Powder-coated sliding windows & patio doors.',
        ])->assertCreated()
            ->assertJsonPath('data.quote_number', 'QT-2026-001')
            ->assertJsonPath('data.is_external_word', true)
            ->assertJsonPath('data.total_amount', '450000.00');

        $this->assertSame('Powder-coated sliding windows & patio doors.', $project->fresh()->scope_summary);

        // Estimator cannot convert a quotation to an invoice (financial act => 403)
        $quoteId = $project->quotations()->firstOrFail()->id;
        $this->postJson("/api/v1/quotations/{$quoteId}/convert-to-invoice")->assertForbidden();
    }

    public function test_payment_updates_invoice_balance_blocks_overpayment_and_locks_receipt_amount(): void
    {
        [, $inv] = $this->createProjectAndInvoice();
        $this->actingAs($this->user(Role::Accountant), 'web');

        // 50% advance payment
        $first = $this->pay($inv, '50000.00', 'advance_50')
            ->assertCreated()
            ->assertJsonPath('data.receipt_number', 'REC-'.now()->year.'-001')
            ->assertJsonPath('data.amount', '50000.00');

        $this->assertSame('partial', $inv->fresh()->status);
        $this->assertSame('50000.00', (string) $inv->fresh()->paid_amount);

        // Overpayment and zero/negative amounts blocked
        $this->pay($inv, '50000.01')->assertStatus(422);
        $this->pay($inv, '0.00')->assertStatus(422);

        // Exact remaining balance marks invoice paid
        $this->pay($inv, '50000.00', 'final_20')
            ->assertCreated()
            ->assertJsonPath('data.receipt_number', 'REC-'.now()->year.'-002');
        $this->assertSame('paid', $inv->fresh()->status);
        $this->assertSame('100000.00', (string) $inv->fresh()->paid_amount);

        // Receipt cannot be edited or deleted via HTTP (no routes => 405)
        $receiptId = $first->json('data.id');
        $this->putJson("/api/v1/payments/{$receiptId}", ['amount' => '1.00'])->assertStatus(405);
        $this->patchJson("/api/v1/payments/{$receiptId}", ['amount' => '1.00'])->assertStatus(405);
        $this->deleteJson("/api/v1/payments/{$receiptId}")->assertStatus(405);

        // Receipt `amount` is locked even at Eloquent model level
        $payment = Payment::findOrFail($receiptId);
        $this->assertThrows(function () use ($payment) {
            $payment->amount = '1.00';
            $payment->save();
        }, LogicException::class);

        // Financial records can NEVER be hard-deleted
        $this->assertThrows(fn () => $payment->forceDelete(), LogicException::class);
    }

    public function test_estimator_role_receives_403_and_stripped_profit_fields(): void
    {
        [$project, $invoice] = $this->createProjectAndInvoice();
        $this->actingAs($this->user(Role::Estimator), 'web');

        // Financial endpoints must return 403 Forbidden
        $this->getJson('/api/v1/dashboard')->assertForbidden();
        $this->getJson('/api/v1/invoices')->assertForbidden();
        $this->getJson("/api/v1/invoices/{$invoice->id}")->assertForbidden();
        $this->getJson('/api/v1/payments')->assertForbidden();
        $this->getJson('/api/v1/expenses')->assertForbidden();
        $this->getJson('/api/v1/audit-logs')->assertForbidden();

        // Project list and detail must omit profit/financial keys completely
        $listRow = $this->getJson('/api/v1/projects')->assertOk()->json('data.0');
        $showRow = $this->getJson("/api/v1/projects/{$project->id}")->assertOk()->json('data');

        foreach ([$listRow, $showRow] as $row) {
            $this->assertArrayNotHasKey('net_profit', $row);
            $this->assertArrayNotHasKey('total_expenses', $row);
            $this->assertArrayNotHasKey('paid_amount', $row);
            $this->assertArrayNotHasKey('pending_receivable', $row);
        }
    }

    public function test_accountant_sees_dashboard_and_profit_but_not_owner_audit_logs(): void
    {
        $this->createProjectAndInvoice();
        $this->actingAs($this->user(Role::Accountant), 'web');

        $this->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonPath('data.overall_receivables.total_pending', '100000.00')
            ->assertJsonStructure([
                'data' => [
                    'collected_this_month',
                    'active_projects_count',
                    'overall_receivables' => ['total_pending', 'by_client', 'by_project'],
                    'total_revenue',
                    'total_expenses',
                    'net_profit',
                    'project_profitability',
                ],
            ]);

        $this->getJson('/api/v1/projects')
            ->assertOk()
            ->assertJsonStructure(['data' => [['net_profit', 'total_expenses', 'paid_amount', 'pending_receivable']]]);

        // Audit logs are strictly owner-only
        $this->getJson('/api/v1/audit-logs')->assertForbidden();
    }

    public function test_audit_logs_record_every_financial_creation_and_void_action(): void
    {
        [$project, $invoice] = $this->createProjectAndInvoice();
        $owner = $this->user(Role::Owner);
        $this->actingAs($owner, 'web');

        // 1. Invoice creation was logged
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'created',
            'model_type' => Invoice::class,
            'model_id' => $invoice->id,
        ]);

        // 2. Payment creation is logged with user_id & ip_address
        $paymentId = $this->pay($invoice, '40000.00', 'advance_50')->assertCreated()->json('data.id');
        $payCreateLog = AuditLog::where('model_type', Payment::class)
            ->where('model_id', $paymentId)
            ->where('action', 'created')
            ->first();
        $this->assertNotNull($payCreateLog);
        $this->assertSame($owner->id, $payCreateLog->user_id);
        $this->assertNotEmpty($payCreateLog->ip_address);
        $this->assertSame('40000.00', (string) ($payCreateLog->new_values['amount'] ?? ''));

        // 3. Voiding payment requires reason, restores invoice balance, and logs 'voided' with old/new values
        $this->postJson("/api/v1/payments/{$paymentId}/void", [])->assertStatus(422);
        $this->postJson("/api/v1/payments/{$paymentId}/void", ['void_reason' => 'Cheque returned unpaid'])->assertOk();

        $this->assertSame('0.00', (string) $invoice->fresh()->paid_amount);
        $this->assertSame('unpaid', $invoice->fresh()->status);

        $payVoidLog = AuditLog::where('model_type', Payment::class)
            ->where('model_id', $paymentId)
            ->where('action', 'voided')
            ->first();
        $this->assertNotNull($payVoidLog);
        $this->assertSame($owner->id, $payVoidLog->user_id);
        $this->assertSame('valid', $payVoidLog->old_values['status'] ?? null);
        $this->assertSame('void', $payVoidLog->new_values['status'] ?? null);
        $this->assertSame('Cheque returned unpaid', $payVoidLog->new_values['void_reason'] ?? null);

        // 4. Expense creation and voiding are both logged
        $expenseId = $this->postJson('/api/v1/expenses', [
            'project_id' => $project->id,
            'category' => 'material',
            'vendor_or_worker' => 'Alumex PLC',
            'bill_no' => 'ALX-9901',
            'amount' => '25000.00',
            'expense_date' => now()->toDateString(),
        ])->assertCreated()->json('data.id');

        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $owner->id,
            'action' => 'created',
            'model_type' => Expense::class,
            'model_id' => $expenseId,
        ]);

        $this->postJson("/api/v1/expenses/{$expenseId}/void", ['void_reason' => 'Duplicate supplier bill'])->assertOk();
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $owner->id,
            'action' => 'voided',
            'model_type' => Expense::class,
            'model_id' => $expenseId,
        ]);

        // 5. Owner can read audit logs via API
        $this->getJson('/api/v1/audit-logs')->assertOk()->assertJsonStructure(['data' => [['action', 'model_short', 'ip_address']]]);

        // 6. Audit logs themselves are strictly immutable / append-only
        $this->assertThrows(fn () => $payVoidLog->update(['action' => 'tampered']), LogicException::class);
        $this->assertThrows(fn () => $payVoidLog->delete(), LogicException::class);
    }

    public function test_login_is_throttled_after_five_attempts_and_blocks_inactive_users(): void
    {
        $inactive = $this->user(Role::Owner, false);
        $this->postJson('/api/v1/login', ['email' => $inactive->email, 'password' => 'Password#2026'])
            ->assertStatus(422);

        for ($i = 0; $i < 4; $i++) {
            $this->postJson('/api/v1/login', ['email' => 'nobody@primealuminium.lk', 'password' => 'wrong'])
                ->assertStatus(422);
        }

        // 6th attempt within 1 minute hits throttle:5,1 => 429 Too Many Requests
        $this->postJson('/api/v1/login', ['email' => 'nobody@primealuminium.lk', 'password' => 'wrong'])
            ->assertStatus(429);
    }

    public function test_database_seeder_creates_three_users_and_consistent_sample_data(): void
    {
        $this->seed(\Database\Seeders\DatabaseSeeder::class);

        $this->assertDatabaseHas('users', ['email' => 'owner@primealuminium.lk', 'role' => 'owner']);
        $this->assertDatabaseHas('users', ['email' => 'accounts@primealuminium.lk', 'role' => 'accountant']);
        $this->assertDatabaseHas('users', ['email' => 'staff@primealuminium.lk', 'role' => 'estimator']);

        // Sample quotation QT-2026-001 converted cleanly to INV-2026-001 with matching sequence_no
        $this->assertDatabaseHas('quotations', ['quote_number' => 'QT-2026-001', 'sequence_no' => 1]);
        $this->assertDatabaseHas('invoices', ['invoice_number' => 'INV-2026-001', 'sequence_no' => 1, 'status' => 'partial']);
        $this->assertDatabaseHas('invoices', ['invoice_number' => 'INV-2026-003', 'sequence_no' => 3, 'status' => 'paid']);
        $this->assertDatabaseHas('payments', ['receipt_number' => 'REC-'.now()->year.'-001', 'status' => 'valid']);
        $this->assertDatabaseHas('expenses', ['category' => 'salary', 'project_id' => null, 'status' => 'valid']);
    }

    public function test_sales_overview_and_company_salary_expenses(): void
    {
        $this->createProjectAndInvoice();

        // Estimator is blocked from /sales
        $this->actingAs($this->user(Role::Estimator), 'web');
        $this->getJson('/api/v1/sales')->assertForbidden();

        // Accountant can view /sales and record employee salaries without a project_id
        $this->app['auth']->forgetGuards();
        $accountant = $this->user(Role::Accountant);
        $this->actingAs($accountant, 'web');

        $this->getJson('/api/v1/sales')
            ->assertOk()
            ->assertJsonStructure(['data' => ['summary' => ['total_invoiced', 'total_collected', 'pending_receivables'], 'by_method', 'monthly_trend']]);

        // Employee name is required for salary category
        $this->postJson('/api/v1/expenses', [
            'project_id' => null,
            'category' => 'salary',
            'amount' => '85000.00',
            'expense_date' => now()->toDateString(),
        ])->assertStatus(422);

        $salId = $this->postJson('/api/v1/expenses', [
            'project_id' => null,
            'category' => 'salary',
            'vendor_or_worker' => 'Kasun Perera',
            'description' => 'Monthly salary',
            'bill_no' => 'SAL-001',
            'amount' => '85000.00',
            'expense_date' => now()->toDateString(),
        ])->assertCreated()
            ->assertJsonPath('data.project_id', null)
            ->assertJsonPath('data.category', 'salary')
            ->json('data.id');

        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $accountant->id,
            'action' => 'created',
            'model_type' => Expense::class,
            'model_id' => $salId,
        ]);
    }

    public function test_custom_project_milestone_stages_validate_100_percent_and_persist_on_receipt(): void
    {
        [$project, $inv] = $this->createProjectAndInvoice();
        $this->actingAs($this->user(Role::Accountant), 'web');

        // Must sum to 100%
        $this->patchJson("/api/v1/projects/{$project->id}/milestones", [
            'payment_milestones' => [
                ['label' => 'Stage 1', 'percentage' => 40],
                ['label' => 'Stage 2', 'percentage' => 40],
            ],
        ])->assertStatus(422);

        // Valid 4-stage schedule saves cleanly
        $this->patchJson("/api/v1/projects/{$project->id}/milestones", [
            'payment_milestones' => [
                ['label' => 'Mobilization', 'percentage' => 30],
                ['label' => 'Material Supply', 'percentage' => 30],
                ['label' => 'Installation', 'percentage' => 25],
                ['label' => 'Retention', 'percentage' => 15],
            ],
        ])->assertOk()->assertJsonCount(4, 'data.payment_milestones');

        // Recording a payment with custom milestone_label stores it on the immutable receipt
        $this->postJson('/api/v1/payments', [
            'project_id' => $project->id,
            'invoice_id' => $inv->id,
            'milestone_type' => 'custom',
            'milestone_label' => 'Mobilization (30%)',
            'amount' => '30000.00',
            'payment_date' => now()->toDateString(),
            'payment_method' => 'cash',
        ])->assertCreated()->assertJsonPath('data.milestone_label', 'Mobilization (30%)');

        // Paid Stage #1 (Mobilization 30%) is now LOCKED: trying to change its % must fail (422)
        $this->patchJson("/api/v1/projects/{$project->id}/milestones", [
            'payment_milestones' => [
                ['label' => 'Mobilization', 'percentage' => 40],
                ['label' => 'Remaining', 'percentage' => 60],
            ],
        ])->assertStatus(422);

        // Editing only the UNPAID remaining stages while keeping Stage #1 untouched succeeds!
        $this->patchJson("/api/v1/projects/{$project->id}/milestones", [
            'payment_milestones' => [
                ['label' => 'Mobilization', 'percentage' => 30],
                ['label' => 'Final Balance', 'percentage' => 70],
            ],
        ])->assertOk()->assertJsonCount(2, 'data.payment_milestones');
    }

    public function test_pin_login_profile_management_and_pin_throttling(): void
    {
        $owner = $this->user(Role::Owner);
        $accountant = $this->user(Role::Accountant);

        // Set PIN & update profile as owner
        $this->actingAs($owner, 'web');
        $this->patchJson('/api/v1/profile', ['name' => 'Kavindu Owner', 'email' => $owner->email])
            ->assertOk()
            ->assertJsonPath('data.name', 'Kavindu Owner');

        $this->putJson('/api/v1/profile/pin', [
            'current_password' => 'Password#2026',
            'pin' => '4829',
        ])->assertOk()->assertJsonPath('data.has_pin', true);

        // Another user cannot reuse the exact same 4-digit PIN
        $this->app['auth']->forgetGuards();
        $this->actingAs($accountant, 'web');
        $this->putJson('/api/v1/profile/pin', [
            'current_password' => 'Password#2026',
            'pin' => '4829',
        ])->assertStatus(422);

        // Log out and sign in with 4-digit PIN (stateful SPA Origin header activates Sanctum session)
        $this->app['auth']->forgetGuards();
        $this->withHeaders(['Origin' => 'http://localhost:3000'])
            ->postJson('/api/v1/login/pin', ['pin' => '4829'])
            ->assertOk()
            ->assertJsonPath('data.email', $owner->email);

        // Failed PIN login throttles after 5 total attempts by IP (1 valid + 4 invalid = 5; 6th => 429)
        $this->postJson('/api/v1/logout')->assertOk();
        $this->app['auth']->forgetGuards();
        for ($i = 0; $i < 4; $i++) {
            $this->withHeaders(['Origin' => 'http://localhost:3000'])
                ->postJson('/api/v1/login/pin', ['pin' => '9999'])
                ->assertStatus(422);
        }
        $this->withHeaders(['Origin' => 'http://localhost:3000'])
            ->postJson('/api/v1/login/pin', ['pin' => '9999'])
            ->assertStatus(429);
    }

    public function test_variation_order_accumulates_project_total_without_altering_original_invoice(): void
    {
        [$project, $origInv] = $this->createProjectAndInvoice();
        $this->actingAs($this->user(Role::Owner), 'web');

        // Mark project completed & fully paid on original invoice (100,000.00)
        $this->pay($origInv, '100000.00', 'final_20')->assertCreated();
        $project->update(['status' => 'completed']);

        // Customer requests extra work mid/post project: Variation Quotation for 50,000.00
        $varQuoteId = $this->postJson('/api/v1/quotations', [
            'project_id' => $project->id,
            'issue_date' => '2026-04-10',
            'is_external_word' => true,
            'is_variation' => true,
            'variation_title' => 'Extra Pantry Glass Partition',
            'scope_summary' => 'Supply and install tempered glass pantry door.',
            'total_amount' => '50000.00',
        ])->assertCreated()
            ->assertJsonPath('data.is_variation', true)
            ->assertJsonPath('data.variation_title', 'Extra Pantry Glass Partition')
            ->json('data.id');

        // Convert variation to its own invoice (INV-2026-002)
        $varInvId = $this->postJson("/api/v1/quotations/{$varQuoteId}/convert-to-invoice")
            ->assertCreated()
            ->assertJsonPath('data.invoice_number', 'INV-2026-002')
            ->assertJsonPath('data.total_amount', '50000.00')
            ->json('data.id');

        // Original invoice remains untouched (100,000.00, paid); Project total_value becomes 150,000.00 and re-opens to in_progress
        $this->assertSame('100000.00', (string) $origInv->fresh()->total_amount);
        $this->assertSame('paid', $origInv->fresh()->status);
        $this->assertSame('150000.00', (string) $project->fresh()->total_value);
        $this->assertSame('in_progress', $project->fresh()->status);

        // Recording payment against the variation invoice works seamlessly
        $varInv = Invoice::findOrFail($varInvId);
        $this->pay($varInv, '50000.00', 'custom')->assertCreated();
        $this->assertSame('paid', $varInv->fresh()->status);
    }

    public function test_project_status_can_be_updated_manually_while_respecting_rbac(): void
    {
        [$project] = $this->createProjectAndInvoice();

        // Accountant can move project to in_progress and receives financial aggregates
        $this->actingAs($this->user(Role::Accountant), 'web');
        $this->patchJson("/api/v1/projects/{$project->id}/status", ['status' => 'in_progress'])
            ->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonStructure(['data' => ['net_profit', 'paid_amount', 'pending_receivable']]);

        // Invalid status is rejected (422)
        $this->patchJson("/api/v1/projects/{$project->id}/status", ['status' => 'bogus'])
            ->assertStatus(422);

        // Estimator can mark completed, and response still strips all profit/financial keys
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->user(Role::Estimator), 'web');
        $row = $this->patchJson("/api/v1/projects/{$project->id}/status", ['status' => 'completed'])
            ->assertOk()
            ->assertJsonPath('data.status', 'completed')
            ->json('data');

        $this->assertArrayNotHasKey('net_profit', $row);
        $this->assertArrayNotHasKey('total_expenses', $row);
        $this->assertArrayNotHasKey('paid_amount', $row);
        $this->assertArrayNotHasKey('pending_receivable', $row);
    }

    public function test_invoice_settlement_discount_waive_off_and_one_step_payment_waive(): void
    {
        // Scenario 1: Rs. 100,000 invoice -> Rs. 80,000 paid -> waive remaining Rs. 20,000 via dedicated discount endpoint
        [$project, $inv] = $this->createProjectAndInvoice();

        // Estimator cannot apply discount (403 Forbidden)
        $this->actingAs($this->user(Role::Estimator), 'web');
        $this->postJson("/api/v1/invoices/{$inv->id}/discount", [
            'amount' => '20000.00',
            'discount_reason' => 'Unauthorized discount attempt',
        ])->assertForbidden();

        // Accountant pays Rs. 80,000 then waives remaining Rs. 20,000
        $this->app['auth']->forgetGuards();
        $accountant = $this->user(Role::Accountant);
        $this->actingAs($accountant, 'web');

        $this->pay($inv, '80000.00', 'advance_50')->assertCreated();

        // Cannot waive more than outstanding balance (20,000.00)
        $this->postJson("/api/v1/invoices/{$inv->id}/discount", [
            'amount' => '25000.00',
            'discount_reason' => 'Too large discount',
        ])->assertStatus(422);

        // Waive exact remaining Rs. 20,000.00
        $this->postJson("/api/v1/invoices/{$inv->id}/discount", [
            'amount' => '20000.00',
            'discount_reason' => 'Final settlement discount agreed with customer',
        ])->assertOk()
            ->assertJsonPath('data.total_amount', '100000.00')
            ->assertJsonPath('data.discount_amount', '20000.00')
            ->assertJsonPath('data.net_amount', '80000.00')
            ->assertJsonPath('data.paid_amount', '80000.00')
            ->assertJsonPath('data.outstanding', '0.00')
            ->assertJsonPath('data.status', 'paid');

        // Project financials & dashboard reflect 0.00 pending, 80,000.00 cash, and 80,000.00 net profit (not inflated by 20k)
        $this->getJson("/api/v1/projects/{$project->id}")
            ->assertOk()
            ->assertJsonPath('data.discount_amount', '20000.00')
            ->assertJsonPath('data.net_value', '80000.00')
            ->assertJsonPath('data.paid_amount', '80000.00')
            ->assertJsonPath('data.pending_receivable', '0.00')
            ->assertJsonPath('data.net_profit', '80000.00');

        $this->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonPath('data.overall_receivables.total_pending', '0.00')
            ->assertJsonPath('data.total_revenue', '80000.00');

        // Audit log captured the invoice discount update with user_id & reason
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $accountant->id,
            'action' => 'updated',
            'model_type' => Invoice::class,
            'model_id' => $inv->id,
        ]);

        // Scenario 2: 1-step Record Payment + Waive Remaining atomically
        [, $inv2] = $this->createProjectAndInvoice();
        $this->postJson('/api/v1/payments', [
            'project_id' => $inv2->project_id,
            'invoice_id' => $inv2->id,
            'milestone_type' => 'final_20',
            'amount' => '95000.00',
            'payment_date' => now()->toDateString(),
            'payment_method' => 'bank_transfer',
            'reference_no' => 'BOC-SETTLE-99',
            'waive_remaining' => true,
            'discount_reason' => 'Goodwill settlement discount on handover',
        ])->assertCreated();

        $inv2->refresh();
        $this->assertSame('paid', $inv2->status);
        $this->assertSame('95000.00', (string) $inv2->paid_amount);
        $this->assertSame('5000.00', (string) $inv2->discount_amount);
        $this->assertSame('Goodwill settlement discount on handover', $inv2->discount_reason);
    }

    public function test_itemized_quotation_supports_mixed_sqft_and_unit_lump_sum_rows(): void
    {
        $owner = $this->user(Role::Owner);
        $this->actingAs($owner, 'web');

        $customer = Customer::create(['name' => 'Amana Bank', 'address' => 'Kandy']);
        $project = app(NumberingService::class)->createProject([
            'customer_id' => $customer->id,
            'title' => 'Kandy Branch Interior Fit-Out',
        ]);

        $res = $this->postJson('/api/v1/quotations', [
            'project_id' => $project->id,
            'issue_date' => '2026-10-30',
            'is_external_word' => false,
            'items' => [
                ['area' => 'GYPSUM WALL PARTITION - SINGLE SIDE', 'description' => 'Supply and installation of gypsum wall', 'unit' => 'Sq.ft', 'qty' => '185.00', 'rate' => '700.00'],
                ['area' => 'TEMPERED D/DOOR', 'description' => '12mm Tempered Double Door', 'unit' => 'UNIT', 'qty' => '1', 'rate' => '0', 'amount' => '120000.00'],
                ['area' => null, 'description' => 'Dismantling and removal of existing ceiling', 'unit' => null, 'qty' => '0', 'rate' => '0', 'amount' => '28500.00'],
            ],
        ])->assertCreated();

        // 185 * 700 = 129,500 + 120,000 + 28,500 = 278,000.00
        $res->assertJsonPath('data.total_amount', '278000.00')
            ->assertJsonPath('data.items.0.amount', '129500.00')
            ->assertJsonPath('data.items.1.amount', '120000.00')
            ->assertJsonPath('data.items.2.amount', '28500.00');
    }

    public function test_expense_bill_attachment_upload_private_view_and_rbac(): void
    {
        Storage::fake('local');
        [$project] = $this->createProjectAndInvoice();

        $accountant = $this->user(Role::Accountant);
        $this->actingAs($accountant, 'web');

        // Upload multiple supplier bills (PDF + JPG photo) while creating a material expense
        $pdf = UploadedFile::fake()->create('alumex-material-bill.pdf', 180, 'application/pdf');
        $jpg = UploadedFile::fake()->create('delivery-note-page2.jpg', 120, 'image/jpeg');
        $res = $this->post('/api/v1/expenses', [
            'project_id' => $project->id,
            'category' => 'material',
            'vendor_or_worker' => 'Alumex PLC',
            'bill_no' => 'ALX-5501',
            'amount' => '500000.00',
            'expense_date' => now()->toDateString(),
            'attachments' => [$pdf, $jpg],
        ], ['Accept' => 'application/json'])->assertCreated();

        $expenseId = $res->json('data.id');
        $att1Id = $res->json('data.attachments.0.id');
        $att2Id = $res->json('data.attachments.1.id');

        $res->assertJsonPath('data.has_attachment', true)
            ->assertJsonPath('data.attachments_count', 2)
            ->assertJsonPath('data.attachments.0.name', 'alumex-material-bill.pdf')
            ->assertJsonPath('data.attachments.1.name', 'delivery-note-page2.jpg');

        // Accountant can view/stream each private attachment
        $this->get("/api/v1/expenses/{$expenseId}/attachments/{$att1Id}")->assertOk();
        $this->get("/api/v1/expenses/{$expenseId}/attachments/{$att2Id}")->assertOk();

        // Estimator is blocked (403 Forbidden) from viewing supplier bills
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->user(Role::Estimator), 'web');
        $this->get("/api/v1/expenses/{$expenseId}/attachments/{$att1Id}")->assertForbidden();

        // Owner can add another bill photo to the existing expense (now 3 total) and remove 1
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->user(Role::Owner), 'web');
        $photo3 = UploadedFile::fake()->create('glass-bill-page3.png', 90, 'image/png');
        $this->post("/api/v1/expenses/{$expenseId}/attachments", [
            'attachments' => [$photo3],
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.attachments_count', 3);

        $this->deleteJson("/api/v1/expenses/{$expenseId}/attachments/{$att2Id}")
            ->assertOk()
            ->assertJsonPath('data.attachments_count', 2);

        // Cannot attach bills to a voided expense
        $this->postJson("/api/v1/expenses/{$expenseId}/void", ['void_reason' => 'Cancelled supplier order'])->assertOk();
        $this->post("/api/v1/expenses/{$expenseId}/attachments", [
            'attachments' => [UploadedFile::fake()->create('late.pdf', 50, 'application/pdf')],
        ], ['Accept' => 'application/json'])->assertStatus(422);
    }

    public function test_server_side_a4_pdf_generation_for_quotation_invoice_and_receipt_with_rbac(): void
    {
        [$project, $invoice] = $this->createProjectAndInvoice();
        $quotation = $project->quotations()->firstOrFail();

        $this->actingAs($this->user(Role::Accountant), 'web');
        $paymentId = $this->pay($invoice, '50000.00', 'advance_50')->assertCreated()->json('data.id');

        // Accountant/Owner can download Quotation, Invoice, and Receipt PDFs
        foreach ([
            "/api/v1/quotations/{$quotation->id}/pdf",
            "/api/v1/invoices/{$invoice->id}/pdf",
            "/api/v1/payments/{$paymentId}/pdf",
        ] as $url) {
            $pdfRes = $this->get($url)->assertOk();
            $pdfRes->assertHeader('Content-Type', 'application/pdf');
            $this->assertStringStartsWith('%PDF-', (string) $pdfRes->getContent());
        }

        // Estimator can download Quotation PDF, but receives 403 Forbidden for Invoice & Receipt PDFs
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->user(Role::Estimator), 'web');
        $this->get("/api/v1/quotations/{$quotation->id}/pdf")->assertOk();
        $this->get("/api/v1/invoices/{$invoice->id}/pdf")->assertForbidden();
        $this->get("/api/v1/payments/{$paymentId}/pdf")->assertForbidden();
    }
}
