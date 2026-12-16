<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\User;
use App\Services\NumberingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Requires MySQL (see phpunit.xml). Covers RBAC, numbering, payments and void rules. */
class FinancialApiTest extends TestCase
{
    use RefreshDatabase;

    private function user(Role $role): User
    {
        $u = new User(['name' => $role->value, 'email' => "{$role->value}@t.lk", 'password' => 'secret-pass']);
        $u->forceFill(['role' => $role, 'is_active' => true])->save();

        return $u;
    }

    /** @return array{0: \App\Models\Project, 1: Invoice} project + invoice of LKR 100,000.00 */
    private function invoice(): array
    {
        $n = app(NumberingService::class);
        $c = Customer::create(['name' => 'Test Customer']);
        $p = $n->createProject(['customer_id' => $c->id, 'title' => 'Test']);
        $q = $n->createQuotation($p, ['issue_date' => '2026-01-10', 'status' => 'approved'], [
            ['description' => 'Window', 'qty' => '10.00', 'rate' => '10000.00'],
        ]);

        return [$p, $n->convertToInvoice($q)];
    }

    private function pay(Invoice $i, string $amount)
    {
        return $this->postJson('/api/v1/payments', [
            'project_id' => $i->project_id, 'invoice_id' => $i->id, 'milestone_type' => 'custom',
            'amount' => $amount, 'payment_date' => now()->toDateString(), 'payment_method' => 'cash',
        ]);
    }

    public function test_estimator_cannot_see_financials_or_dashboard(): void
    {
        [$p] = $this->invoice();
        $this->actingAs($this->user(Role::Estimator), 'web');

        $this->getJson('/api/v1/dashboard')->assertForbidden();
        $this->getJson('/api/v1/payments')->assertForbidden();
        $this->getJson('/api/v1/expenses')->assertForbidden();

        $row = $this->getJson('/api/v1/projects')->assertOk()->json('data.0');
        $this->assertArrayNotHasKey('net_profit', $row);
        $this->assertArrayNotHasKey('total_expenses', $row);
        $this->assertArrayNotHasKey('pending_receivable', $row);
    }

    public function test_accountant_sees_profit_and_dashboard(): void
    {
        $this->invoice();
        $this->actingAs($this->user(Role::Accountant), 'web');

        $this->getJson('/api/v1/dashboard')->assertOk()->assertJsonPath('data.overall_receivables.total_pending', '100000.00');
        $this->getJson('/api/v1/projects')->assertOk()->assertJsonStructure(['data' => [['net_profit', 'pending_receivable']]]);
    }

    public function test_invoice_reuses_quotation_sequence_number(): void
    {
        [, $invoice] = $this->invoice();
        $this->assertSame('INV-2026-001', $invoice->invoice_number);
        $this->assertSame('QT-2026-001', $invoice->quotation->quote_number);
    }

    public function test_payment_updates_invoice_and_blocks_overpayment(): void
    {
        [, $inv] = $this->invoice();
        $this->actingAs($this->user(Role::Accountant), 'web');

        $this->pay($inv, '40000.00')->assertCreated()->assertJsonPath('data.receipt_number', 'REC-'.now()->year.'-001');
        $this->assertSame('partial', $inv->fresh()->status);

        $this->pay($inv, '60000.01')->assertStatus(422);        // overpayment
        $this->pay($inv, '0.00')->assertStatus(422);            // min:0.01
        $this->pay($inv, '60000.00')->assertCreated();
        $this->assertSame('paid', $inv->fresh()->status);
    }

    public function test_void_requires_reason_and_restores_balance(): void
    {
        [, $inv] = $this->invoice();
        $this->actingAs($this->user(Role::Owner), 'web');
        $id = $this->pay($inv, '50000.00')->json('data.id');

        $this->postJson("/api/v1/payments/$id/void", [])->assertStatus(422);
        $this->postJson("/api/v1/payments/$id/void", ['void_reason' => 'Cheque bounced'])->assertOk();

        $this->assertSame('0.00', (string) $inv->fresh()->paid_amount);
        $this->assertSame('unpaid', $inv->fresh()->status);
        $this->postJson("/api/v1/payments/$id/void", ['void_reason' => 'Again again'])->assertStatus(422);
    }

    public function test_receipts_cannot_be_edited_or_deleted(): void
    {
        [, $inv] = $this->invoice();
        $this->actingAs($this->user(Role::Owner), 'web');
        $id = $this->pay($inv, '1000.00')->json('data.id');

        $this->putJson("/api/v1/payments/$id", ['amount' => '1.00'])->assertStatus(405);
        $this->deleteJson("/api/v1/payments/$id")->assertStatus(405);

        $this->expectException(\LogicException::class);
        $p = Payment::findOrFail($id);
        $p->amount = '1.00';
        $p->save();
    }

    public function test_convert_endpoint_approves_and_confirms_project(): void
    {
        $n = app(NumberingService::class);
        $p = $n->createProject(['customer_id' => Customer::create(['name' => 'C'])->id, 'title' => 'T']);
        $q = $n->createQuotation($p, ['issue_date' => '2026-02-01', 'is_external_word' => true, 'total_amount' => '250000.00'], []);
        $this->actingAs($this->user(Role::Owner), 'web');

        $this->postJson("/api/v1/quotations/{$q->id}/convert-to-invoice")
            ->assertCreated()->assertJsonPath('data.invoice_number', 'INV-2026-001')->assertJsonPath('data.total_amount', '250000.00');
        $this->assertSame('confirmed', $p->fresh()->status);
        $this->assertSame('approved', $q->fresh()->status);
        $this->postJson("/api/v1/quotations/{$q->id}/convert-to-invoice")->assertStatus(422);
    }

    public function test_login_is_throttled_after_five_attempts(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/login', ['email' => 'x@y.lk', 'password' => 'bad'])->assertStatus(422);
        }
        $this->postJson('/api/v1/login', ['email' => 'x@y.lk', 'password' => 'bad'])->assertStatus(429);
    }
}
