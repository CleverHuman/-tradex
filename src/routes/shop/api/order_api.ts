import { log } from "../../../utils/logger.ts";
import { api } from "../../../lib/api.ts";
import { config } from "../../../middleware/apiauth.ts";
import type {
    CreateOrderRequest,
    CreateOrderResponse,
    UpdateOrderStatusRequest,
    UpdateOrderStatusResponse,
    GetOrderResponse,
    GetUserOrdersParams,
    GetUserOrdersResponse
} from "../types/order.ts";

const ORDER_BASE_URL = `${config.apiBaseUrl}/orders`;

interface ApiResponse<T> {
    code: number;
    msg: string;
    data: T;
}

export async function createOrder(request: CreateOrderRequest): Promise<CreateOrderResponse> {
    try {
        const response = await api.post<ApiResponse<CreateOrderResponse>>(`${ORDER_BASE_URL}/create`, request);
        if (!response.data || response.data.code !== 200) {
            throw new Error(`Failed to create order: ${response.data?.msg || 'Unknown error'}`);
        }
        return response.data.data;
    } catch (error) {
        log.error("Error creating order:", error);
        throw error;
    }
}

export async function updateOrderStatus(orderId: string, request: UpdateOrderStatusRequest): Promise<UpdateOrderStatusResponse> {
    try {
        const response = await api.put<ApiResponse<UpdateOrderStatusResponse>>(
            `${ORDER_BASE_URL}/${orderId}/status`,
            request
        );
        if (!response.data || response.data.code !== 200) {
            throw new Error(`Failed to update order status: ${response.data?.msg || 'Unknown error'}`);
        }
        return response.data.data;
    } catch (error) {
        log.error("Error updating order status:", error);
        throw error;
    }
}

export async function getOrder(orderId: string): Promise<GetOrderResponse> {
    try {
        const response = await api.get<ApiResponse<GetOrderResponse>>(`${ORDER_BASE_URL}/${orderId}`);
        if (!response.data || response.data.code !== 200) {
            throw new Error(`Failed to get order: ${response.data?.msg || 'Unknown error'}`);
        }
        return response.data.data;
    } catch (error) {
        log.error("Error getting order:", error);
        throw error;
    }
}

export async function getUserOrders(userId: number, params: GetUserOrdersParams = {}): Promise<GetUserOrdersResponse> {
    try {
        const queryParams = new URLSearchParams();
        if (params.page) queryParams.append('page', params.page.toString());
        if (params.pageSize) queryParams.append('pageSize', params.pageSize.toString());
        if (params.status) queryParams.append('status', params.status);
        if (params.startDate) queryParams.append('startDate', params.startDate);
        if (params.endDate) queryParams.append('endDate', params.endDate);

        const response = await api.get<ApiResponse<GetUserOrdersResponse>>(
            `${ORDER_BASE_URL}/user/${userId}?${queryParams.toString()}`
        );
        if (!response.data || response.data.code !== 200) {
            throw new Error(`Failed to get user orders: ${response.data?.msg || 'Unknown error'}`);
        }
        return response.data.data;
    } catch (error) {
        log.error("Error getting user orders:", error);
        throw error;
    }
}

// 获取订单支付状态
export async function getOrderPaymentStatus(orderId: string): Promise<{ status: string; paymentUrl?: string }> {
    try {
        const response = await api.get<ApiResponse<{ status: string; paymentUrl?: string }>>(
            `${ORDER_BASE_URL}/${orderId}/payment`
        );
        if (!response.data || response.data.code !== 200) {
            throw new Error(`Failed to get order payment status: ${response.data?.msg || 'Unknown error'}`);
        }
        return response.data.data;
    } catch (error) {
        log.error("Error getting order payment status:", error);
        throw error;
    }
}

// 取消订单
export async function cancelOrder(orderId: string, reason?: string): Promise<{ success: boolean; message: string }> {
    try {
        const response = await api.post<ApiResponse<{ success: boolean; message: string }>>(
            `${ORDER_BASE_URL}/${orderId}/cancel`,
            { reason }
        );
        if (!response.data || response.data.code !== 200) {
            throw new Error(`Failed to cancel order: ${response.data?.msg || 'Unknown error'}`);
        }
        return response.data.data;
    } catch (error) {
        log.error("Error canceling order:", error);
        throw error;
    }
}

// 确认订单
export async function confirmOrder(orderId: string): Promise<{ success: boolean; message: string }> {
    try {
        const response = await api.post<ApiResponse<{ success: boolean; message: string }>>(
            `${ORDER_BASE_URL}/${orderId}/confirm`,
            {}
        );
        if (!response.data || response.data.code !== 200) {
            throw new Error(`Failed to confirm order: ${response.data?.msg || 'Unknown error'}`);
        }
        return response.data.data;
    } catch (error) {
        log.error("Error confirming order:", error);
        throw error;
    }
} 