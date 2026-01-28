# Admin Guide

## Quick Reply Commands

### /manage_reply
- **Purpose**: Manage quick reply messages
- **Usage**: `/manage_reply`
- **Actions**:
  - Add new quick replies
  - Edit existing quick replies
  - Delete quick replies
  - View all quick replies

## Customer Management Commands

### /add_points
- **Purpose**: Add points to customer's account
- **Usage**: `/add_points <amount>`
- **Example**: `/add_points 100`

### /membership_level
- **Purpose**: Check customer's membership level
- **Usage**: `/membership_level`

## Support Commands

### /greeting
- **Purpose**: Send greeting message to customer
- **Usage**: `/greeting`

### /tracking
- **Purpose**: Request order tracking information
- **Usage**: `/tracking`

### /order_issue
- **Purpose**: Handle order-related issues
- **Usage**: `/order_issue`

### /delivery_issue
- **Purpose**: Handle delivery-related issues
- **Usage**: `/delivery_issue`

### /it_issue
- **Purpose**: Handle IT-related issues
- **Usage**: `/it_issue`


## Payment and Order Commands

### /payment
- **Purpose**: Initiate payment process
- **Usage**: `/payment`
- **Flow**:
  1. Select payment method (BTC, USDT, XMR)
  2. Enter order details in the following format:
     ```
     SKU, Amount, Quantity, Shipping Code, Address
     ```
  3. System will validate the order and generate payment QR code
  4. Both support group and customer will receive order confirmation and payment QR code
- **Example**:
  ```
  BN, 50, 1, EP, Mike Thomas, 19 Mulgrave Road, Perth, WA, 6000
  ```

### /cancel_order
- **Purpose**: Cancel current order input process
- **Usage**: `/cancel_order`
- **When to use**: When you need to exit the order input state to respond to customer messages
- **Note**: This command only works when you are in the order input state

## Debug Commands

### /debug_cache
- **Purpose**: View cached data for debugging
- **Usage**: 
  - `/debug_cache product` - Show product cache data
  - `/debug_cache user <userId>` - Show user data
  - `/debug_cache order <orderId>` - Show order data
  - `/debug_cache list` - List all cache keys
- **Examples**:
  - `/debug_cache product`
  - `/debug_cache user 123456`
  - `/debug_cache order ORD123456`
  - `/debug_cache list`

## System Commands

## Best Practices

1. **Quick Replies**
   - Keep responses concise and professional
   - Update quick replies regularly based on common questions
   - Use appropriate emojis to make responses friendly

2. **Customer Management**
   - Always verify customer identity before adding points
   - Document any changes to customer accounts
   - Be consistent with membership level benefits

3. **Support Process**
   - Use appropriate commands for different types of issues
   - Always confirm customer's issue before providing solutions
   - Document all support interactions

4. **Payment Processing**
   - Double-check order details before confirming
   - Verify payment method with customer
   - Keep track of order IDs for future reference
   - Use /cancel_order if you need to respond to customer messages during order input

5. **Debugging**
   - Use /debug_cache to verify data when issues occur
   - Check product cache for stock and price information
   - Verify user data for membership and points
   - Monitor order status through cache

## Error Handling

1. **Command Errors**
   - If a command fails, try using it again
   - Check if you have the necessary permissions
   - Verify the command format

2. **Payment Issues**
   - If order validation fails, check the error message
   - Verify product SKU and stock availability
   - Ensure correct shipping code is used
   - Check address format

3. **Cache Issues**
   - Use /debug_cache to identify data problems
   - Check if cache keys exist
   - Verify data format and content

## Security Notes

1. **Customer Data**
   - Never share customer information
   - Use secure channels for sensitive data
   - Follow data protection guidelines

2. **Payment Security**
   - Verify payment details before processing
   - Keep payment information confidential
   - Monitor for suspicious activities

3. **System Access**
   - Keep your admin credentials secure
   - Log out when not using the system
   - Report any security concerns immediately 