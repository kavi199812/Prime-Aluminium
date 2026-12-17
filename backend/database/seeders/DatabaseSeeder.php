<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Project;
use App\Models\User;
use App\Services\NumberingService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // DEV/TEST ONLY — change these passwords/PINs; never seed users in production.
        $users = [
            ['Owner', 'owner@primealuminium.lk', Role::Owner, '1001'],
            ['Accountant', 'accounts@primealuminium.lk', Role::Accountant, '2002'],
            ['Estimator (Staff)', 'staff@primealuminium.lk', Role::Estimator, '3003'],
        ];
        foreach ($users as [$name, $email, $role, $pin]) {
            $u = User::firstOrNew(['email' => $email]);
            $u->forceFill([
                'name' => $name,
                'password' => 'Password#2026',
                'pin_hash' => \Illuminate\Support\Facades\Hash::make($pin),
                'role' => $role,
                'is_active' => true,
            ])->save();
        }

        DB::transaction(fn () => $this->sampleData(app(NumberingService::class)));
    }

    private function sampleData(NumberingService $n): void
    {
        $customers = [
            Customer::create(['name' => 'Ceylon Hospitality Holdings (Pvt) Ltd', 'phone' => '+94 11 234 5678', 'email' => 'procurement@ceylonhospitality.lk', 'address' => '45, Galle Road, Colombo 03']),
            Customer::create(['name' => 'Mr. Nimal Perera', 'phone' => '+94 77 123 4567', 'email' => 'nimal.perera@example.lk', 'address' => '12/A, Temple Road, Kandy']),
            Customer::create(['name' => 'Southern Heights Apartments', 'phone' => '+94 91 222 3344', 'email' => 'info@southernheights.lk', 'address' => '88, Matara Road, Galle']),
        ];

        // 1) Fully quoted -> approved -> invoiced -> 50% advance paid, project in progress
        $p1 = $n->createProject([
            'customer_id' => $customers[0]->id, 'title' => 'Hotel Facade - Aluminium Curtain Wall (Colombo 03)',
            'scope_summary' => 'Supply and installation of aluminium curtain wall with 8mm tempered glazing, floors 1-6.',
            'total_value' => '0', 'status' => 'in_progress', 'start_date' => '2026-02-01', 'end_date' => '2026-06-30',
        ]);
        $q1 = $n->createQuotation($p1, [
            'issue_date' => '2026-01-10', 'valid_until' => '2026-02-10', 'status' => 'approved',
            'terms_conditions' => "50% advance, 30% on progress, 20% on completion.\nPrices in LKR, excluding VAT.",
        ], [
            ['dwg_no' => 'CW-01', 'area' => 'Front elevation', 'description' => 'Curtain wall unit, anodised bronze, 8mm tempered glass', 'unit' => 'sqft', 'qty' => '1200.00', 'rate' => '8500.00'],
            ['dwg_no' => 'CW-02', 'area' => 'Lobby', 'description' => 'Aluminium framed glass entrance doors, double leaf', 'unit' => 'nos', 'qty' => '4.00', 'rate' => '185000.00'],
        ]);
        $p1->update(['total_value' => $q1->total_amount]);
        $i1 = $n->convertToInvoice($q1, ['issue_date' => '2026-02-01', 'due_date' => '2026-03-03']);
        $n->recordPayment([
            'project_id' => $p1->id, 'invoice_id' => $i1->id, 'milestone_type' => 'advance_50',
            'amount' => bcdiv((string) $i1->total_amount, '2', 2), 'payment_date' => '2026-02-03',
            'payment_method' => 'bank_transfer', 'reference_no' => 'BOC-TRF-884512',
        ]);
        foreach ([
            ['material', 'Alumex PLC', 'Aluminium extrusions - bronze anodised', 'ALX-20931', '1250000.00', '2026-02-10'],
            ['material', 'Lanka Glass Industries', '8mm tempered glass panels', 'LGI-5521', '980000.00', '2026-02-18'],
            ['labor', 'Site team - K. Silva', 'Installation labour, week 1-2', null, '145000.50', '2026-03-01'],
            ['transport', 'Rapid Cargo Lanka', 'Lorry hire Colombo site', 'RC-0192', '28500.00', '2026-02-20'],
        ] as [$cat, $vendor, $desc, $bill, $amt, $date]) {
            Expense::create(['project_id' => $p1->id, 'category' => $cat, 'vendor_or_worker' => $vendor, 'description' => $desc, 'bill_no' => $bill, 'amount' => $amt, 'expense_date' => $date]);
        }

        // 2) Sent quotation (external Word document), awaiting customer decision
        $p2 = $n->createProject([
            'customer_id' => $customers[1]->id, 'title' => 'Residential Windows & Sliding Doors - Kandy',
            'scope_summary' => 'Powder-coated aluminium sliding windows and patio doors for a two-storey house.',
            'total_value' => '0', 'status' => 'quoted',
        ]);
        $q2 = $n->createQuotation($p2, [
            'issue_date' => '2026-11-20', 'valid_until' => '2026-12-31', 'is_external_word' => true, 'status' => 'sent',
            'terms_conditions' => 'Validity 30 days. 50% advance required to confirm.',
        ], [
            ['dwg_no' => 'W-01', 'area' => 'Living room', 'description' => 'Sliding window 2-panel, 6mm clear glass', 'unit' => 'nos', 'qty' => '6.00', 'rate' => '42500.00'],
            ['dwg_no' => 'D-01', 'area' => 'Patio', 'description' => 'Sliding patio door 3-panel', 'unit' => 'nos', 'qty' => '2.00', 'rate' => '96000.00'],
        ]);
        $p2->update(['total_value' => $q2->total_amount]);

        // 3) Completed & fully paid
        $p3 = $n->createProject([
            'customer_id' => $customers[2]->id, 'title' => 'Balcony Aluminium Railings - Galle',
            'scope_summary' => 'Aluminium and glass balustrade for 12 balconies.',
            'total_value' => '0', 'status' => 'completed', 'start_date' => '2026-03-01', 'end_date' => '2026-05-15',
        ]);
        $q3 = $n->createQuotation($p3, ['issue_date' => '2026-02-15', 'status' => 'approved'], [
            ['dwg_no' => 'BR-01', 'area' => 'Balconies L1-L4', 'description' => 'Aluminium handrail with 10mm toughened glass', 'unit' => 'lm', 'qty' => '96.00', 'rate' => '15750.00'],
        ]);
        $p3->update(['total_value' => $q3->total_amount]);
        $i3 = $n->convertToInvoice($q3, ['issue_date' => '2026-03-01', 'due_date' => '2026-05-30']);
        $total = (string) $i3->total_amount;
        foreach ([['advance_50', '0.50', '2026-03-02'], ['progress_30', '0.30', '2026-04-10'], ['final_20', null, '2026-05-20']] as [$m, $frac, $d]) {
            $paid = (string) $i3->fresh()->paid_amount;
            $amount = $frac ? bcmul($total, $frac, 2) : bcsub($total, $paid, 2); // final = exact remainder
            $n->recordPayment([
                'project_id' => $p3->id, 'invoice_id' => $i3->id, 'milestone_type' => $m, 'amount' => $amount,
                'payment_date' => $d, 'payment_method' => $m === 'final_20' ? 'cheque' : 'bank_transfer', 'reference_no' => strtoupper($m).'-REF',
            ]);
        }
        Expense::create(['project_id' => $p3->id, 'category' => 'material', 'vendor_or_worker' => 'Alumex PLC', 'description' => 'Handrail profiles', 'bill_no' => 'ALX-18770', 'amount' => '720000.00', 'expense_date' => '2026-03-12']);

        // 4) Company-wide Employee Salaries & Workshop Overhead (project_id = null)
        $thisMonth = now()->startOfMonth()->addDays(4)->toDateString();
        foreach ([
            ['salary', 'Kasun Perera (Senior Fabricator)', 'Monthly salary - '.now()->format('F Y'), 'SAL-'.now()->format('Ym').'-01', '95000.00', $thisMonth],
            ['salary', 'Nuwan Bandara (Site Installer)', 'Monthly salary - '.now()->format('F Y'), 'SAL-'.now()->format('Ym').'-02', '78000.00', $thisMonth],
            ['salary', 'Dilshan Fernando (Helper)', 'Monthly salary - '.now()->format('F Y'), 'SAL-'.now()->format('Ym').'-03', '55000.00', $thisMonth],
            ['rent', 'Kadawatha Workshop Landlord', 'Monthly workshop rent', 'RENT-'.now()->format('Ym'), '125000.00', $thisMonth],
            ['utilities', 'CEB / Sri Lanka Telecom', 'Workshop 3-phase electricity & fibre internet', 'UTIL-'.now()->format('Ym'), '34500.00', $thisMonth],
        ] as [$cat, $vendor, $desc, $bill, $amt, $date]) {
            Expense::create([
                'project_id' => null, 'category' => $cat, 'vendor_or_worker' => $vendor,
                'description' => $desc, 'bill_no' => $bill, 'amount' => $amt, 'expense_date' => $date,
            ]);
        }
    }
}
