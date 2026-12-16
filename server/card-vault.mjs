import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';

// v1: version byte | 96-bit random nonce | 128-bit authentication tag | ciphertext.
// Binding each envelope to its card UUID prevents moving a valid code between rows.
export function cardVault({CARD_ENCRYPTION_KEY:keyHex,APP_SECRET:secret}) {
  if(typeof keyHex!=='string'||!/^[0-9a-f]{64}$/i.test(keyHex)||keyHex.toLowerCase()===secret.toLowerCase())
    throw new Error('CARD_ENCRYPTION_KEY must be a separate 32-byte hex key');
  const key=Buffer.from(keyHex,'hex');
  const aad=id=>Buffer.from('returns:card:v1:'+id);
  return {
    encrypt(id,code) {
      const nonce=randomBytes(12);
      const cipher=createCipheriv('aes-256-gcm',key,nonce);
      cipher.setAAD(aad(id));
      const ciphertext=Buffer.concat([cipher.update(code,'utf8'),cipher.final()]);
      return Buffer.concat([Buffer.from([1]),nonce,cipher.getAuthTag(),ciphertext]);
    },
    expose({code_encrypted:bytes,...card}) {
      if(bytes===null) return {...card,code:null};
      try {
        if(bytes[0]!==1 || bytes.length<30) throw new Error('Invalid card envelope');
        const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(1,13));
        decipher.setAAD(aad(card.id));
        decipher.setAuthTag(bytes.subarray(13,29));
        const code=Buffer.concat([decipher.update(bytes.subarray(29)),decipher.final()]).toString('utf8');
        return {...card,code};
      } catch {
        // Never mislabel a damaged envelope as a historical card or expose its contents.
        return {...card,code:null,code_unavailable:true};
      }
    }
  };
}
