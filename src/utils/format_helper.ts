/**
 * Smart formatting for product model display in TG messages
 * Removes unnecessary .00 for integers and trailing zeros for decimals
 * 
 * @param model - The model string (e.g., "200.00", "0.50", "0.25", "100.00g")
 * @returns Formatted model string (e.g., "200", "0.5", "0.25", "100g")
 */
export function formatModelForDisplay(model: string | number): string {
  if (!model) return "";
  
  const modelStr = String(model);
  
  // Extract number part and unit part using regex
  const match = modelStr.match(/^(\d+(?:\.\d+)?)(.*)$/);
  if (!match) return modelStr;
  
  const [, numberPart, unitPart] = match;
  const num = parseFloat(numberPart);
  
  // Format the number to remove unnecessary trailing zeros
  // parseFloat automatically removes trailing zeros: 0.50 -> 0.5, 200.00 -> 200
  const formattedNumber = num.toString();
  
  return formattedNumber + unitPart;
}

/**
 * Smart formatting for product model with unit display
 * 
 * @param model - The model value
 * @param unit - The unit string (e.g., "g", "ml") 
 * @returns Formatted display string (e.g., "200g", "0.25g")
 */
export function formatModelWithUnit(model: string | number, unit?: string): string {
  const formattedModel = formatModelForDisplay(model);
  const unitStr = unit || "";
  return formattedModel + unitStr;
} 