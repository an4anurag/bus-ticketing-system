/**
 * Trip ID Encoder/Decoder
 * Encodes UUIDs to shorter strings with mixed case, numbers, and special characters
 */

// Custom character set: uppercase, lowercase, numbers, and URL-safe special characters
// Using URL-safe special chars: - _ . ~ (these don't need encoding in URLs)
const ENCODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@$%&*-_.~';
const BASE = ENCODE_CHARS.length;

/**
 * Encode a UUID to a shorter string with mixed characters
 * @param {string} tripId - UUID string
 * @returns {string} Encoded trip ID
 */
export function encodeTripId(tripId) {
  if (!tripId) return '';
  
  try {
    // Remove dashes from UUID
    const uuidWithoutDashes = tripId.replace(/-/g, '');
    
    // Convert hex string to BigInt for base conversion
    let num = BigInt('0x' + uuidWithoutDashes);
    
    // Convert to custom base using the character set
    let encoded = '';
    if (num === 0n) {
      return ENCODE_CHARS[0];
    }
    
    while (num > 0n) {
      const remainder = Number(num % BigInt(BASE));
      encoded = ENCODE_CHARS[remainder] + encoded;
      num = num / BigInt(BASE);
    }
    
    return encoded;
  } catch (error) {
    console.error('Error encoding trip ID:', error);
    return tripId; // Return original if encoding fails
  }
}

/**
 * Decode an encoded string back to UUID
 * @param {string} encodedId - Encoded trip ID
 * @returns {string} Decoded UUID
 */
export function decodeTripId(encodedId) {
  if (!encodedId) return '';
  
  try {
    // Check if it's already a UUID format (contains dashes)
    if (encodedId.includes('-') && encodedId.length === 36) {
      return encodedId;
    }
    
    // Convert from custom base back to BigInt
    let num = 0n;
    for (let i = 0; i < encodedId.length; i++) {
      const char = encodedId[i];
      const charIndex = ENCODE_CHARS.indexOf(char);
      
      if (charIndex === -1) {
        // Invalid character, might be old format - try base64url decode
        return decodeBase64Url(encodedId);
      }
      
      num = num * BigInt(BASE) + BigInt(charIndex);
    }
    
    // Convert BigInt to hex string
    let hex = num.toString(16).padStart(32, '0');
    
    // Format as UUID
    return `${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20, 32)}`;
  } catch (error) {
    console.error('Error decoding trip ID:', error);
    // Try base64url decode as fallback
    return decodeBase64Url(encodedId);
  }
}

/**
 * Fallback: Decode base64url format (for backward compatibility)
 * @param {string} encodedId - Base64url encoded trip ID
 * @returns {string} Decoded UUID
 */
function decodeBase64Url(encodedId) {
  try {
    // Convert base64url back to base64
    let base64 = encodedId
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    
    // Add padding if needed
    while (base64.length % 4) {
      base64 += '=';
    }
    
    // Decode base64 to bytes
    const binaryString = atob(base64);
    const bytes = [];
    for (let i = 0; i < binaryString.length; i++) {
      bytes.push(binaryString.charCodeAt(i));
    }
    
    // Convert bytes to hex
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      const hexByte = bytes[i].toString(16).padStart(2, '0');
      hex += hexByte;
    }
    
    // Format as UUID
    return `${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20, 32)}`;
  } catch (error) {
    console.error('Error in base64url decode:', error);
    return encodedId; // Return as-is if all decoding fails
  }
}

