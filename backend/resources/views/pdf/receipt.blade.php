<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>{{ $payment->receipt_number }} | Prime Aluminium (Pvt) Ltd.</title>
<style>
  @page {
    size: A4 portrait;
    margin: 15mm 12mm 22mm 12mm;
  }

  * {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    padding: 0;
    font-family: "DejaVu Sans", Helvetica, Arial, sans-serif;
    font-size: 10.5px;
    line-height: 1.45;
    color: #1a1a1a;
  }

  .pdf-top-bar {
    position: fixed;
    top: -9mm;
    left: 0;
    right: 0;
    width: 100%;
    border-collapse: collapse;
  }
  .pdf-top-bar td {
    height: 7px;
    padding: 0;
    line-height: 0;
    font-size: 0;
  }

  .pdf-footer {
    position: fixed;
    bottom: -16mm;
    left: 0;
    right: 0;
    width: 100%;
  }
  .pdf-footer-contact {
    text-align: center;
    font-size: 9.5px;
    color: #222222;
    margin: 0 0 6px 0;
  }
  .pdf-footer-contact a {
    color: #1a56db;
    text-decoration: underline;
  }
  .pdf-bottom-bar {
    width: 100%;
    border-collapse: collapse;
  }
  .pdf-bottom-bar td {
    height: 7px;
    padding: 0;
    line-height: 0;
    font-size: 0;
  }

  .void-watermark {
    position: fixed;
    top: 38%;
    left: 20%;
    transform: rotate(-30deg);
    font-size: 68px;
    font-weight: bold;
    letter-spacing: 14px;
    color: rgba(220, 38, 38, 0.14);
    border: 6px solid rgba(220, 38, 38, 0.18);
    padding: 8px 26px;
    z-index: -1;
  }

  .header-table {
    width: 100%;
    border-collapse: collapse;
  }
  .header-table td {
    vertical-align: top;
    padding: 0;
  }
  .receipt-badge {
    display: inline-block;
    background: #231F20;
    color: #F2C900;
    font-size: 11px;
    font-weight: bold;
    letter-spacing: 2.5px;
    text-transform: uppercase;
    padding: 4px 12px;
    border-radius: 3px;
  }
  .company-name {
    font-size: 21px;
    font-weight: bold;
    color: #111111;
    margin: 12px 0 2px 0;
    line-height: 1.15;
  }
  .company-tagline {
    font-size: 8.5px;
    letter-spacing: 1.5px;
    color: #444444;
    text-transform: uppercase;
    margin: 0 0 8px 0;
  }
  .company-contact {
    font-size: 10px;
    color: #333333;
    line-height: 1.5;
  }
  .logo-img {
    height: 76px;
    width: auto;
  }
  .date-box {
    margin-top: 8px;
    border-bottom: 1px solid #cbd5e1;
    padding-bottom: 5px;
    font-size: 10.5px;
    line-height: 1.5;
    text-align: right;
  }

  .info-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 18px;
  }
  .info-table > tbody > tr > td {
    width: 50%;
    vertical-align: top;
    padding: 0;
  }
  .section-head-dark {
    border-bottom: 2px solid #231F20;
    padding-bottom: 4px;
    font-size: 9.5px;
    font-weight: bold;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    color: #111111;
    margin: 0 0 7px 0;
  }
  .section-head-gold {
    border-bottom: 2px solid #F2C900;
    padding-bottom: 4px;
    font-size: 9.5px;
    font-weight: bold;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    color: #111111;
    margin: 0 0 7px 0;
  }
  .details-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10px;
  }
  .details-table td {
    padding: 2px 0;
  }
  .details-table td.k {
    color: #64748b;
  }
  .details-table td.v {
    text-align: right;
    font-weight: bold;
    color: #111111;
  }

  /* 2-Column Signature Black & Gold Description Table */
  .desc-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 20px;
    font-size: 10.5px;
  }
  .desc-table th,
  .desc-table td {
    border: 1px solid #231F20;
    padding: 8px 10px;
  }
  .desc-table th.gold {
    background: #F2C900;
    color: #111111;
    text-align: left;
    font-size: 9.5px;
    letter-spacing: 1px;
    text-transform: uppercase;
  }
  .desc-table th.dark {
    background: #231F20;
    color: #ffffff;
    text-align: right;
    font-size: 9.5px;
    letter-spacing: 1px;
    text-transform: uppercase;
    width: 145px;
  }

  /* Running Payment Ledger */
  .ledger-wrap {
    width: 100%;
    margin-top: 12px;
    page-break-inside: avoid;
  }
  .ledger-table {
    width: 390px;
    margin-left: auto;
    border-collapse: collapse;
    font-size: 10px;
  }
  .ledger-table td {
    padding: 5px 8px;
  }
  .ledger-table td.amt {
    text-align: right;
    font-weight: bold;
    white-space: nowrap;
  }
  .ledger-divider td {
    border-bottom: 1px solid #cbd5e1;
  }
  .current-row td {
    background: #fef9c3;
    font-weight: bold;
    color: #111111;
  }
  .this-tag {
    display: inline-block;
    background: #231F20;
    color: #F2C900;
    font-size: 7.5px;
    font-weight: bold;
    padding: 1px 4px;
    border-radius: 2px;
    margin-left: 4px;
  }
  .balance-bar td {
    background: #231F20;
    color: #ffffff;
    font-weight: bold;
    padding: 8px 10px;
    font-size: 11px;
  }
  .balance-bar td.amt {
    color: #F2C900;
    font-size: 13px;
  }

  .words-box {
    margin-top: 18px;
    border: 1px solid #e2e8f0;
    background: #fafbfd;
    padding: 8px 12px;
    font-size: 9.8px;
    page-break-inside: avoid;
  }

  .closing-block {
    margin-top: 24px;
    page-break-inside: avoid;
  }
  .closing-line {
    font-size: 10px;
    font-weight: bold;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: #222222;
    margin: 0 0 38px 0;
  }
  .sig-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.8px;
  }
  .sig-box {
    width: 175px;
    text-align: center;
    border-top: 1px dotted #231F20;
    padding-top: 5px;
  }
  .sig-sub {
    font-size: 8.8px;
    color: #64748b;
    margin-top: 2px;
  }
</style>
</head>
<body>

@if($isVoid)
  <div class="void-watermark">VOID</div>
@endif

{{-- Fixed Top Bar on EVERY Page --}}
<table class="pdf-top-bar">
  <tr>
    <td style="width:50%; background:#231F20;">&nbsp;</td>
    <td style="width:50%; background:#F2C900;">&nbsp;</td>
  </tr>
</table>

{{-- Fixed Bottom Footer on EVERY Page --}}
<div class="pdf-footer">
  <p class="pdf-footer-contact">
    Tel: +94 (77) 476 1805 &nbsp;|&nbsp; Email: <a href="mailto:info.primealuminium@gmail.com">info.primealuminium@gmail.com</a>
  </p>
  <table class="pdf-bottom-bar">
    <tr>
      <td style="width:50%; background:#231F20;">&nbsp;</td>
      <td style="width:50%; background:#F2C900;">&nbsp;</td>
    </tr>
  </table>
</div>

{{-- Header --}}
<table class="header-table">
  <tr>
    <td style="width:68%;">
      <span class="receipt-badge">RECEIPT</span>
      @if($isVoid)
        <span style="display:inline-block; margin-left:6px; background:#fee2e2; color:#b91c1c; font-size:9px; font-weight:bold; padding:3px 8px; border-radius:3px;">VOIDED</span>
      @endif
      <p class="company-name">Prime Aluminium (Pvt) Ltd.</p>
      <p class="company-tagline">FABRICATION BEYOND YOUR IMAGINATION.</p>
      <div class="company-contact">
        +94 (77) 476 1805<br>
        info.primealuminium@gmail.com
      </div>
    </td>
    <td style="width:32%; text-align:right;">
      @if($logoDataUri)
        <img src="{{ $logoDataUri }}" alt="Prime Aluminium" class="logo-img">
      @endif
      <div class="date-box">
        <strong>{{ $paymentDateDots }}</strong><br>
        No: <strong>{{ $payment->receipt_number }}</strong>
      </div>
    </td>
  </tr>
</table>

@if($isVoid && $payment->void_reason)
  <div style="margin-top:10px; padding:6px 8px; border:1px solid #fca5a5; background:#fef2f2; color:#991b1b; font-size:9.5px;">
    <strong>VOIDED RECEIPT:</strong> {{ $payment->void_reason }}
  </div>
@endif

{{-- BILL TO & PAYMENT DETAILS --}}
<table class="info-table">
  <tr>
    <td style="padding-right:16px;">
      <p class="section-head-dark">BILL TO</p>
      <div style="font-size:10.5px; line-height:1.5;">
        <strong>{{ $customer?->name ?? '-' }}</strong><br>
        @if($customer?->address){!! nl2br(e($customer->address)) !!}<br>@endif
        @if($customer?->phone){{ $customer->phone }}<br>@endif
        @if($customer?->email)<span style="color:#64748b; font-size:9.5px;">{{ $customer->email }}</span>@endif
      </div>
    </td>
    <td style="padding-left:16px;">
      <p class="section-head-gold">PAYMENT DETAILS</p>
      <table class="details-table">
        <tr>
          <td class="k">Payment Mode:</td>
          <td class="v">{{ $methodLabel }}</td>
        </tr>
        @if($payment->reference_no)
          <tr>
            <td class="k">Reference No.:</td>
            <td class="v">{{ $payment->reference_no }}</td>
          </tr>
        @endif
        @if($invoice)
          <tr>
            <td class="k">Invoice Ref.:</td>
            <td class="v">{{ $invoice->invoice_number }}</td>
          </tr>
        @endif
        @if($invoice?->quotation)
          <tr>
            <td class="k">Quotation Ref.:</td>
            <td class="v">{{ $invoice->quotation->quote_number }}</td>
          </tr>
        @endif
        <tr>
          <td class="k">This Receipt:</td>
          <td class="v" @if($isVoid) style="text-decoration:line-through; color:#b91c1c;" @endif>{{ $thisReceiptLkr }}</td>
        </tr>
      </table>
    </td>
  </tr>
</table>

{{-- 2-Column Signature Black & Gold Description Table --}}
<table class="desc-table">
  <thead>
    <tr>
      <th class="gold">DESCRIPTION</th>
      <th class="dark">TOTAL (LKR)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>
        <strong>{{ $refDocNo ?: ($project?->title ?? 'Contract Payment') }}@if($project?->title && $refDocNo) &mdash; {{ $project->title }}@endif</strong>
        @if($invoice?->quotation?->is_variation && $invoice->quotation->variation_title)
          <div style="font-size:9.5px; color:#475569; margin-top:2px;">Variation: {{ $invoice->quotation->variation_title }}</div>
        @endif
        <div style="font-size:9.5px; color:#64748b; margin-top:3px;">Current Payment: {{ $currentStageLabel }}</div>
      </td>
      <td style="text-align:right; vertical-align:middle; font-weight:bold;">{{ $contractTotalPlain }}</td>
    </tr>
  </tbody>
</table>

{{-- Cumulative Payment Statement Ledger --}}
<div class="ledger-wrap">
  <table class="ledger-table">
    <tr class="ledger-divider">
      <td><strong>TOTAL</strong></td>
      <td class="amt">{{ $contractTotalPlain }}</td>
    </tr>
    @foreach($ledgerRows as $row)
      <tr @if($row['is_current']) class="current-row" @endif>
        <td style="font-size:9.2px;">
          <strong>{{ $row['num'] }}<sup style="font-size:7px;">{{ $row['sup'] }}</sup></strong>
          {{ $row['stage'] }}
          <span style="color:#64748b;">{{ $row['date'] }}</span>
          @if($row['is_current'])
            <span class="this-tag">THIS RECEIPT</span>
          @endif
        </td>
        <td class="amt" @if($row['is_void']) style="text-decoration:line-through; color:#b91c1c;" @endif>
          ({{ $row['amount_plain'] }})
        </td>
      </tr>
    @endforeach
    @if($hasDiscount)
      <tr style="color:#92400e;">
        <td style="font-size:9.2px;">
          <strong>SETTLEMENT DISCOUNT / WAIVED</strong>@if($discountReason) &mdash; {{ $discountReason }}@endif
        </td>
        <td class="amt">({{ $discountPlain }})</td>
      </tr>
    @endif
    <tr class="ledger-divider" style="border-top:1px solid #cbd5e1;">
      <td style="padding-top:7px; padding-bottom:7px;"><strong>TOTAL PAYMENT RECEIVED</strong></td>
      <td class="amt" style="font-size:11.5px;">{{ $totalReceivedPlain }}</td>
    </tr>
    <tr class="balance-bar">
      <td>BALANCE AMOUNT</td>
      <td class="amt">Rs. {{ $balancePlain }}</td>
    </tr>
  </table>
</div>

{{-- Amount in Words + Note --}}
<div class="words-box">
  <div><strong>Amount Received (This Receipt):</strong> <strong>{{ $thisReceiptLkr }}</strong> <em>({{ $amountWords }})</em></div>
  <div style="font-size:8.8px; color:#64748b; margin-top:3px;">
    Note: All cheque payments are accepted subject to realization. This is an official computer-generated receipt issued by Prime Aluminium (Pvt) Ltd.
  </div>
</div>

{{-- Closing & Signatures --}}
<div class="closing-block">
  <p class="closing-line">THANK YOU FOR YOUR EARLY ATTENTION</p>
  <table class="sig-table">
    <tr>
      <td style="width:50%;">
        <div class="sig-box">
          <strong>Authorised Signature</strong>
          <div class="sig-sub">Prime Aluminium (Pvt) Ltd.</div>
        </div>
      </td>
      <td style="width:50%;">
        <div class="sig-box" style="margin-left:auto;">
          <strong>Customer</strong>
          @if($customer?->name)
            <div class="sig-sub">{{ $customer->name }}</div>
          @endif
        </div>
      </td>
    </tr>
  </table>
</div>

</body>
</html>
