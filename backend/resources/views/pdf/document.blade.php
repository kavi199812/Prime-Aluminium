<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>{{ $documentNumber }} | Prime Aluminium (Pvt) Ltd.</title>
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
    font-size: 10px;
    line-height: 1.45;
    color: #1a1a1a;
  }

  /* Fixed Header Bar — repeats at the EXACT top of EVERY page (Page 1, Page 2, ...) */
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

  /* Fixed Footer — pinned at the EXACT bottom of EVERY page (Page 1, Page 2, ...) */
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

  /* Void watermark */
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

  /* Letterhead */
  .letterhead {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 12px;
  }
  .letterhead td {
    vertical-align: top;
    padding: 0;
  }
  .logo-cell {
    width: 82px;
    padding-right: 14px;
  }
  .logo-img {
    height: 82px;
    width: auto;
  }
  .company-title-table {
    width: 100%;
    border-collapse: collapse;
  }
  .company-name {
    font-size: 20px;
    font-weight: bold;
    color: #111111;
    line-height: 1.15;
    margin: 0;
  }
  .company-tagline {
    font-size: 8px;
    letter-spacing: 1.4px;
    color: #333333;
    text-transform: uppercase;
    margin: 2px 0 0 0;
  }
  .doc-badge {
    display: inline-block;
    background: #231F20;
    color: #F2C900;
    font-size: 9px;
    font-weight: bold;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    padding: 4px 9px;
    border-radius: 3px;
  }
  .company-blurb {
    margin: 7px 0 0 0;
    font-size: 9.5px;
    line-height: 1.48;
    color: #222222;
  }

  /* Meta Row */
  .meta-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
  }
  .meta-table > tbody > tr > td {
    vertical-align: bottom;
    padding: 0;
  }
  .client-table {
    width: 280px;
    border-collapse: collapse;
    font-size: 9.8px;
  }
  .client-table td {
    border-bottom: 1px solid #cbd5e1;
    padding: 3px 4px 3px 0;
    vertical-align: top;
  }
  .client-label {
    width: 68px;
    color: #222222;
  }
  .doc-meta {
    text-align: right;
    font-size: 10px;
    line-height: 1.6;
    color: #333333;
  }
  .doc-meta strong {
    color: #111111;
  }

  .greeting {
    margin: 12px 0 7px 0;
    font-size: 10px;
    color: #64748b;
  }

  /* Signature Black & Yellow BOQ Table */
  .boq-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.3px;
  }
  .boq-table th,
  .boq-table td {
    border: 1px solid #231F20;
    padding: 5px 6px;
  }
  .boq-table thead {
    display: table-header-group;
  }
  .boq-table tr {
    page-break-inside: avoid;
  }
  .boq-table th {
    background: #231F20;
    color: #ffffff;
    font-weight: bold;
    text-align: center;
  }
  .boq-table th.desc-col {
    background: #F2C900;
    color: #111111;
  }
  .boq-table td.num {
    text-align: center;
    vertical-align: middle;
  }
  .boq-table td.desc {
    text-align: left;
    vertical-align: top;
    line-height: 1.4;
    white-space: pre-line;
  }
  .boq-table td.bottom-center {
    text-align: center;
    vertical-align: bottom;
  }
  .boq-table td.bottom-right {
    text-align: right;
    vertical-align: bottom;
    font-weight: bold;
  }
  .boq-table .total-row td {
    font-weight: bold;
    color: #111111;
    padding: 6px;
  }

  .contract-line {
    margin: 9px 0 0 0;
    font-size: 10.2px;
    font-weight: bold;
    color: #111111;
  }

  /* Invoice Balance Box */
  .invoice-summary-wrap {
    width: 100%;
    margin-top: 10px;
    page-break-inside: avoid;
  }
  .invoice-summary {
    width: 265px;
    margin-left: auto;
    border-collapse: collapse;
    border: 1px solid #231F20;
    font-size: 9.8px;
  }
  .invoice-summary td {
    padding: 5px 8px;
    border-bottom: 1px solid #cbd5e1;
  }
  .invoice-summary td.val {
    text-align: right;
    font-weight: bold;
  }
  .invoice-summary tr.discount-row td {
    background: #fffbeb;
    color: #92400e;
  }
  .invoice-summary tr.paid-row td {
    color: #065f46;
  }
  .invoice-summary tr.balance-row td {
    background: #231F20;
    color: #ffffff;
    border-bottom: none;
    font-weight: bold;
    padding: 6px 8px;
  }
  .invoice-summary tr.balance-row td.val {
    color: #F2C900;
  }

  /* Terms */
  .terms-block {
    margin-top: 12px;
    page-break-inside: avoid;
  }
  .terms-title {
    margin: 0 0 4px 0;
    font-size: 10px;
    font-weight: bold;
    color: #111111;
  }
  .terms-list {
    margin: 0;
    padding-left: 16px;
    font-size: 9.3px;
    line-height: 1.45;
    color: #222222;
  }
  .terms-list li {
    margin-bottom: 2.5px;
  }
  .notes-box {
    margin-top: 8px;
    border: 1px solid #cbd5e1;
    background: #f8fafc;
    padding: 6px 8px;
    font-size: 9px;
    color: #222222;
    white-space: pre-line;
  }

  /* Closing & Signatures */
  .closing-block {
    margin-top: 16px;
    page-break-inside: avoid;
  }
  .closing-line {
    margin: 0 0 32px 0;
    font-size: 10px;
    font-weight: bold;
    color: #111111;
  }
  .sig-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.5px;
  }
  .sig-box {
    width: 175px;
    text-align: center;
    border-top: 1px dotted #231F20;
    padding-top: 4px;
  }
  .sig-sub {
    font-size: 8.5px;
    color: #64748b;
    margin-top: 1px;
  }
</style>
</head>
<body>

@if($isVoid)
  <div class="void-watermark">VOID</div>
@endif

{{-- Repeating Fixed Top Bar on EVERY Page --}}
<table class="pdf-top-bar">
  <tr>
    <td style="width:50%; background:#231F20;">&nbsp;</td>
    <td style="width:50%; background:#F2C900;">&nbsp;</td>
  </tr>
</table>

{{-- Repeating Fixed Bottom Footer on EVERY Page --}}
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

{{-- Letterhead --}}
<table class="letterhead">
  <tr>
    @if($logoDataUri)
      <td class="logo-cell">
        <img src="{{ $logoDataUri }}" alt="Prime Aluminium" class="logo-img">
      </td>
    @endif
    <td>
      <table class="company-title-table">
        <tr>
          <td>
            <p class="company-name">Prime Aluminium (Pvt) Ltd.</p>
            <p class="company-tagline">FABRICATION BEYOND YOUR IMAGINATION.</p>
          </td>
          @if($isInvoice || $isVariation)
            <td style="text-align:right; vertical-align:top;">
              <span class="doc-badge">
                @if($isVariation)
                  {{ $isInvoice ? 'VARIATION INVOICE' : 'VARIATION QUOTATION' }}
                @else
                  TAX / COMMERCIAL INVOICE
                @endif
              </span>
            </td>
          @endif
        </tr>
      </table>
      <p class="company-blurb">
        We Provide High-Quality Services And Quality-Assured Products Trusted By Consumers. Ceiling, Tempered Glass
        Panel, Aluminium Pantry Cupboards, Aluminium Doors, Aluminum Windows, Aluminium Partitions, Aluminium Louvers,
        Aluminium Composite Panel, Shower Cubicles, Hand Railings, Flooring, ACP And Glazing Work.
      </p>
    </td>
  </tr>
</table>

@if($isVoid && $voidReason)
  <div style="margin:8px 0; padding:6px 8px; border:1px solid #fca5a5; background:#fef2f2; color:#991b1b; font-size:9.5px;">
    <strong>VOIDED:</strong> {{ $voidReason }}
  </div>
@endif

{{-- Client Info & Document Reference --}}
<table class="meta-table">
  <tr>
    <td style="width:58%;">
      <table class="client-table">
        <tr>
          <td class="client-label"><strong>Name</strong></td>
          <td><strong>{{ $customer?->name ?? '-' }}</strong></td>
        </tr>
        <tr>
          <td class="client-label">Phone No</td>
          <td>{{ $customer?->phone ?: '-' }}</td>
        </tr>
        <tr>
          <td class="client-label">Address</td>
          <td><strong>{{ $customer?->address ?: '-' }}</strong></td>
        </tr>
        @if($project?->title)
          <tr>
            <td class="client-label">Project</td>
            <td>{{ $project->title }}@if($isVariation && $variationTitle) &mdash; {{ $variationTitle }}@endif</td>
          </tr>
        @endif
      </table>
    </td>
    <td class="doc-meta" style="width:42%;">
      <div>Date: <strong>{{ $issueDate }}</strong></div>
      <div>{{ $isInvoice ? 'Invoice Number:' : 'Reference Number:' }} <strong>{{ $documentNumber }}</strong></div>
      @if($isInvoice && $referenceQuoteNumber)
        <div>Ref. Quotation: <strong>{{ $referenceQuoteNumber }}</strong></div>
      @endif
      @if($secondaryDate)
        <div>{{ $secondaryDateLabel }}: <strong>{{ $secondaryDate }}</strong></div>
      @endif
    </td>
  </tr>
</table>

<p class="greeting">
  {{ $isInvoice
      ? 'Thank you for your business. Please find the invoice summary for the agreed works below.'
      : 'Thank you for your interest in our company and the opportunity to quote.' }}
</p>

{{-- BOQ Table OR Lump-Sum Scope Table --}}
@if($isExternalWord || count($items) === 0)
  <table class="boq-table">
    <thead>
      <tr>
        <th style="width:32px;">No</th>
        <th style="width:120px;">Project / Area</th>
        <th class="desc-col">Description (Scope of Works)</th>
        <th style="width:95px;">Total Value</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="num">01</td>
        <td class="num">{{ ($isVariation && $variationTitle) ? $variationTitle : ($project?->title ?? 'Contract Works') }}</td>
        <td class="desc">{{ trim((string) $scopeSummary) ?: 'Supply, fabrication, and installation of aluminium works as per agreed specification.' }}</td>
        <td class="bottom-right">{{ $totalAmountFormatted }}</td>
      </tr>
      <tr class="total-row">
        <td>&nbsp;</td>
        <td colspan="2">TOTAL AMOUNT</td>
        <td style="text-align:right;">{{ $totalAmountFormatted }}</td>
      </tr>
    </tbody>
  </table>
@else
  <table class="boq-table">
    <thead>
      <tr>
        <th style="width:28px;">No</th>
        <th style="width:38px;">Dwg<br>No.</th>
        <th style="width:92px;">Area</th>
        <th class="desc-col">Description</th>
        <th style="width:62px;">Unit/Sq.ft</th>
        <th style="width:64px;">Price/Sq. ft</th>
        <th style="width:80px;">Total Value</th>
      </tr>
    </thead>
    <tbody>
      @foreach($items as $item)
        <tr>
          <td class="num">{{ $item['item_no'] }}</td>
          <td class="num">{{ $item['dwg_no'] }}</td>
          <td class="num" style="white-space:pre-line;">{{ $item['area'] }}</td>
          <td class="desc">{{ $item['description'] }}</td>
          <td class="bottom-center">{{ $item['qty_display'] }}</td>
          <td class="bottom-center">{{ $item['rate_display'] }}</td>
          <td class="bottom-right">{{ $item['amount_display'] }}</td>
        </tr>
      @endforeach
      <tr class="total-row">
        <td>&nbsp;</td>
        <td>&nbsp;</td>
        <td colspan="4">TOTAL AMOUNT</td>
        <td style="text-align:right;">{{ $totalAmountFormatted }}</td>
      </tr>
    </tbody>
  </table>
@endif

<p class="contract-line">
  Total amount for the contract completes with transport and workmen {{ $totalAmountLkr }}
</p>

{{-- Invoice Payment & Settlement Discount Summary --}}
@if($isInvoice && $paidAmountLkr !== null && $outstandingAmountLkr !== null)
  <div class="invoice-summary-wrap">
    <table class="invoice-summary">
      <tr>
        <td>Invoice Total</td>
        <td class="val">{{ $totalAmountLkr }}</td>
      </tr>
      @if($hasDiscount)
        <tr class="discount-row">
          <td>
            Less: Settlement Discount
            @if($discountReason)
              <div style="font-size:8.5px; margin-top:2px;">{{ $discountReason }}</div>
            @endif
          </td>
          <td class="val">&minus; {{ $discountAmountLkr }}</td>
        </tr>
      @endif
      <tr class="paid-row">
        <td>Paid to Date</td>
        <td class="val">{{ $paidAmountLkr }}</td>
      </tr>
      <tr class="balance-row">
        <td>Balance Due</td>
        <td class="val">{{ $outstandingAmountLkr }}</td>
      </tr>
    </table>
  </div>
@endif

{{-- General Terms & Conditions --}}
<div class="terms-block">
  <p class="terms-title">General Terms &amp; Conditions</p>
  <ul class="terms-list">
    @foreach($generalTerms as $term)
      <li><strong>{{ $term['title'] }}</strong> &ndash; {{ $term['body'] }}</li>
    @endforeach
  </ul>
</div>

{{-- Payment Terms --}}
<div class="terms-block">
  <p class="terms-title">Payment Terms</p>
  <ul class="terms-list">
    @foreach($stages as $stage)
      <li>
        <strong>{{ $stage['label'] }}</strong> &ndash; {{ $stage['percentage'] }}% of the total
        {{ $isInvoice ? 'invoice' : 'quotation' }} amount ({{ $stage['amount_lkr'] }})@if(!empty($stage['description'])) &mdash; {{ $stage['description'] }}@endif.
      </li>
    @endforeach
    <li><strong>Delayed Payment</strong> &ndash; Any delay in payments may affect the delivery and installation schedule.</li>
    <li><strong>Mode of Payment</strong> &ndash; Payments can be made via bank transfer, Cheque, or any mutually agreed method.</li>
  </ul>

  @if(!empty(trim((string) $termsConditions)))
    <div class="notes-box"><strong>Additional Notes:</strong><br>{{ trim((string) $termsConditions) }}</div>
  @endif
</div>

{{-- Closing & Signatures --}}
<div class="closing-block">
  <p class="closing-line">Your early attention is most welcome</p>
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
