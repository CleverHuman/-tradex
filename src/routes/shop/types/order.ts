export interface ShippingAddress {
    name: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    country: string;
    zipCode: string;
}

export interface OrderItem {
    productId: number;
    sku: string;
    quantity: number;
    price: number;
    total: number;
}

export interface CreateOrderRequest {
    userId: number;
    couponId?: number;
    couponCode?: string;
    couponAmount?: number;
    items: OrderItem[];
    totalAmount: number;
    shippingAddress: ShippingAddress;
    paymentMethod: string;
    status: string;
}

export interface CreateOrderResponse {
    code: number;
    msg: string;
    data: {
        orderId: string;
        orderNumber: string;
        status: string;
        totalAmount: number;
        createdAt: string;
    }
}

export interface UpdateOrderStatusRequest {
    status: string;
    remark?: string;
}

export interface UpdateOrderStatusResponse {
    code: number;
    msg: string;
    data: {
        orderId: string;
        status: string;
        updatedAt: string;
    }
}

export interface GetOrderResponse {
    code: number;
    msg: string;
    data: {
        orderId: string;
        orderNumber: string;
        userId: number;
        status: string;
        items: OrderItem[];
        totalAmount: number;
        shippingAddress: ShippingAddress;
        paymentMethod: string;
        couponInfo?: {
            couponId: number;
            couponCode: string;
            discountAmount: number;
        };
        createdAt: string;
        updatedAt: string;
    }
}

export interface GetUserOrdersParams {
    page?: number;
    pageSize?: number;
    status?: string;
    startDate?: string;
    endDate?: string;
}

export interface GetUserOrdersResponse {
    code: number;
    msg: string;
    data: {
        total: number;
        page: number;
        pageSize: number;
        orders: Array<{
            orderId: string;
            orderNumber: string;
            status: string;
            totalAmount: number;
            createdAt: string;
        }>;
    }
} 