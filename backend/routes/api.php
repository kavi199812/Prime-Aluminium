<?php

use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\CustomerController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\ExpenseController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\ProjectController;
use App\Http\Controllers\Api\V1\QuotationController;
use App\Http\Controllers\Api\V1\SalesController;
use App\Http\Controllers\Auth\AuthController;
use Illuminate\Support\Facades\Route;

// Stateful SPA cookie auth. CSRF cookie: GET /sanctum/csrf-cookie
Route::prefix('v1')->group(function () {
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:5,1');
    Route::post('login/pin', [AuthController::class, 'loginWithPin'])->middleware('throttle:5,1');

    Route::middleware(['auth:sanctum', 'throttle:api'])->group(function () {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);
        Route::patch('profile', [AuthController::class, 'updateProfile']);
        Route::put('profile/password', [AuthController::class, 'updatePassword']);
        Route::put('profile/pin', [AuthController::class, 'updatePin']);
        Route::delete('profile/pin', [AuthController::class, 'removePin']);

        Route::apiResource('customers', CustomerController::class);
        Route::apiResource('projects', ProjectController::class)->except('destroy');
        Route::patch('projects/{project}/status', [ProjectController::class, 'updateStatus']);
        Route::patch('projects/{project}/milestones', [ProjectController::class, 'updateMilestones']);

        Route::apiResource('quotations', QuotationController::class)->except('destroy');
        Route::get('quotations/{quotation}/pdf', [QuotationController::class, 'pdf']);
        Route::post('quotations/{quotation}/convert-to-invoice', [QuotationController::class, 'convertToInvoice']);

        Route::apiResource('invoices', InvoiceController::class)->only(['index', 'show']);
        Route::get('invoices/{invoice}/pdf', [InvoiceController::class, 'pdf']);
        Route::post('invoices/{invoice}/discount', [InvoiceController::class, 'applyDiscount']);

        // No PUT/PATCH/DELETE for payments or expenses — void only.
        Route::apiResource('payments', PaymentController::class)->only(['index', 'show', 'store']);
        Route::get('payments/{payment}/pdf', [PaymentController::class, 'pdf']);
        Route::post('payments/{payment}/void', [PaymentController::class, 'void']);

        Route::apiResource('expenses', ExpenseController::class)->only(['index', 'show', 'store']);
        Route::get('expenses/{expense}/attachment', [ExpenseController::class, 'attachment']);
        Route::post('expenses/{expense}/attachment', [ExpenseController::class, 'uploadAttachment']);
        Route::post('expenses/{expense}/attachments', [ExpenseController::class, 'uploadAttachment']);
        Route::get('expenses/{expense}/attachments/{attachment}', [ExpenseController::class, 'showAttachment']);
        Route::delete('expenses/{expense}/attachments/{attachment}', [ExpenseController::class, 'destroyAttachment']);
        Route::post('expenses/{expense}/void', [ExpenseController::class, 'void']);

        Route::get('dashboard', DashboardController::class);
        Route::get('sales', SalesController::class);
        Route::get('audit-logs', [AuditLogController::class, 'index']);
    });
});
