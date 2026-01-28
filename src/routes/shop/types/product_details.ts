export interface ProductDetails {
  id: number;
  productId: string;
  name: string;
  description: string;
  imageUrl: string;
  category: string;
  status: number;
}

export interface ProductDetailsMap {
  [productId: string]: ProductDetails;
} 