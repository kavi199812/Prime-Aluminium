<?php

use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\CustomerController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\ExpenseController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\ProjectController;
use App\Http\Controllers\Api\V1\QuotationController;
use App\Http\Controllers\Auth\AuthController;
use Illuminate\Support\Facades\Route;

// Stateful SPA cookie auth. CSRF cookie: GET /sanctum/csrf-cookie
Route::prefix('v1')->group(function () {
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:5,1');

    Route::middleware(['auth:sanctum', 'throttle:api'])->group(function () {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);

        Route::apiResource('customers', CustomerController::class);
        Route::apiResource('projects', ProjectController::class)->except('destroy');

        Route::apiResource('quotations', QuotationController::class)->except('destroy');
        Route::post('quotations/{quotation}/convert-to-invoice', [QuotationController::class, 'convertToInvoice']);

        Route::apiResource('invoices', InvoiceController::class)->only(['index', 'show']);

        // No PUT/PATCH/DELETE for payments or expenses — void only.
        Route::apiResource('payments', PaymentController::class)->only(['index', 'show', 'store']);
        Route::post('payments/{payment}/void', [PaymentController::class, 'void']);

        Route::apiResource('expenses', ExpenseController::class)->only(['index', 'show', 'store']);
        Route::post('expenses/{expense}/void', [ExpenseController::class, 'void']);

        Route::get('dashboard', DashboardController::class);
        Route::get('audit-logs', [AuditLogController::class, 'index']);
    });
});
