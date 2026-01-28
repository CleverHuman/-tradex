# Telegram Customer Service Bot Admin Guide

## Table of Contents
1. [Introduction](#introduction)
2. [Reply Management](#reply-management)
3. [Daily Operation Guide](#daily-operation-guide)
4. [Feature List](#feature-list)
5. [Important Notes](#important-notes)

## Introduction

This bot system is designed to provide customer service support, featuring automated replies and human customer service intervention. As an administrator, you can manage quick replies and handle customer inquiries.

## Reply Management

### Enter Reply Management Mode
1. Send `/manage_reply` in the group
2. The system will display available management options:
   - Add new reply
   - Edit existing reply
   - Delete reply
   - View all replies
3. Default Customer Service Commands (New commands with the same name will override original content)
   - /greeting
   - /add_points
   - /delivery_issue
   - /order_issue
   - /tracking
   - /it_issue
   - /membership_level
   - /payment

### Add New Reply
1. Click "Add new reply" in the management interface
2. Click according to prompts:
   - Trigger command (e.g., `/greeting`)
   - Command description (brief explanation of command purpose)
   - Reply content (specific content to be sent to users)
3. Confirm addition

### Edit Existing Reply
1. Click "Edit reply" in the management interface
2. Select the reply to edit from the list
3. You can modify:
   - Reply content
4. Confirm modification

### Delete Reply
1. Click "Delete reply" in the management interface
2. Select the reply to delete
3. Confirm deletion (Note: This action cannot be undone)

## Daily Operation Guide

### Customer Conversation Management
- Each customer's conversation takes place in a separate topic (Topic)
- The system automatically creates customer-specific topics
- All customer text messages will be forwarded to corresponding topics

### Replying to Customers
- Reply directly in the topic
- Supports text messages
- Can use configured quick reply commands

## Feature List

### Basic Features
1. `/start` - Start using the bot

### Shopping Features
1. Product browsing and purchasing
2. Shopping cart management
3. Order processing
4. Discount code usage

### Customer Service Features
1. Automatic creation of customer-specific topics
2. Message forwarding to support group
3. Text message support
4. Topic management

### Management Features
1. `/manage_reply` - Manage quick replies
2. Customer topic management
3. Order status updates
4. Product management

## Important Notes

1. Reply Management
   - Command names must start with `/`
   - Use simple and memorable command names
   - Check for existing commands before adding new ones
   - Command names should use lowercase English letters

2. Security Reminders
   - Only administrators can use the `/manage_reply` command
   - Do not use management commands in customer groups
   - Regularly check reply content for accuracy

3. Best Practices
   - Keep reply content concise and clear
   - Regularly update commonly used reply content
   - Set up quick replies for different types of issues
   - Reply content can include emojis to make communication more friendly

## Frequently Asked Questions

Q: How do I modify configured reply content?
A: Use the `/manage_reply` command to enter the management interface, select "Edit reply" option to modify.

Q: Why are some commands not working?
A: Check if the command name is correct (case sensitive), or use `/manage_reply` to view all available commands.

## Support Contact

If you encounter any issues while using the system, please contact the technical support team for assistance. 