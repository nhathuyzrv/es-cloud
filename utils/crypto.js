const crypto = require('crypto');

function encryptBuffer(buffer, password) {
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = crypto.scryptSync(password, salt, 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return Buffer.concat([salt, iv, authTag, encrypted]);
}

function decryptBuffer(encryptedBuffer, password) {
    if (!encryptedBuffer || encryptedBuffer.length < 44) {
        throw new Error('INVALID_FILE');
    }
    const salt = encryptedBuffer.subarray(0, 16);
    const iv = encryptedBuffer.subarray(16, 28);
    const authTag = encryptedBuffer.subarray(28, 44);
    const ciphertext = encryptedBuffer.subarray(44);
    const key = crypto.scryptSync(password, salt, 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function encryptFileWithName(buffer, originalName, password) {
    const salt = crypto.randomBytes(16);
    const key = crypto.scryptSync(password, salt, 32);

    const fileIv = crypto.randomBytes(12);
    const fileCipher = crypto.createCipheriv('aes-256-gcm', key, fileIv);
    const encryptedContent = Buffer.concat([fileCipher.update(buffer), fileCipher.final()]);
    const fileAuthTag = fileCipher.getAuthTag();
    const encryptedBuffer = Buffer.concat([salt, fileIv, fileAuthTag, encryptedContent]);

    const nameIv = crypto.randomBytes(12);
    const nameCipher = crypto.createCipheriv('aes-256-gcm', key, nameIv);
    const encryptedNameBytes = Buffer.concat([
        nameCipher.update(Buffer.from(originalName, 'utf8')),
        nameCipher.final()
    ]);
    const nameAuthTag = nameCipher.getAuthTag();
    const namePayload = Buffer.concat([nameIv, nameAuthTag, encryptedNameBytes]);
    const encryptedFilename = namePayload.toString('base64url') + '.enc';

    return { encryptedBuffer, encryptedFilename };
}

function verifyEncryptedFilename(saltBuffer, encryptedFilename, password) {
    if (!saltBuffer || saltBuffer.length !== 16) {
        throw new Error('INVALID_SALT');
    }
    if (!encryptedFilename || !encryptedFilename.toLowerCase().endsWith('.enc')) {
        throw new Error('INVALID_FILENAME');
    }

    const encodedName = encryptedFilename.slice(0, -4);
    const namePayload = Buffer.from(encodedName, 'base64url');
    if (namePayload.length < 28) {
        throw new Error('INVALID_FILENAME');
    }

    const key = crypto.scryptSync(password, saltBuffer, 32);
    const nameIv = namePayload.subarray(0, 12);
    const nameAuthTag = namePayload.subarray(12, 28);
    const encryptedNameBytes = namePayload.subarray(28);

    const nameDecipher = crypto.createDecipheriv('aes-256-gcm', key, nameIv);
    nameDecipher.setAuthTag(nameAuthTag);
    const decryptedNameBytes = Buffer.concat([nameDecipher.update(encryptedNameBytes), nameDecipher.final()]);
    const originalFilename = decryptedNameBytes.toString('utf8');

    if (!originalFilename) {
        throw new Error('INVALID_FILENAME');
    }

    return originalFilename;
}

function decryptFileWithName(encryptedBuffer, encryptedFilename, password) {
    if (!encryptedBuffer || encryptedBuffer.length < 44) {
        throw new Error('INVALID_FILE');
    }
    if (!encryptedFilename || !encryptedFilename.toLowerCase().endsWith('.enc')) {
        throw new Error('INVALID_FILENAME');
    }

    const salt = encryptedBuffer.subarray(0, 16);
    const fileIv = encryptedBuffer.subarray(16, 28);
    const fileAuthTag = encryptedBuffer.subarray(28, 44);
    const ciphertext = encryptedBuffer.subarray(44);
    const key = crypto.scryptSync(password, salt, 32);

    const fileDecipher = crypto.createDecipheriv('aes-256-gcm', key, fileIv);
    fileDecipher.setAuthTag(fileAuthTag);
    const decryptedBuffer = Buffer.concat([fileDecipher.update(ciphertext), fileDecipher.final()]);

    const originalFilename = verifyEncryptedFilename(salt, encryptedFilename, password);

    return { decryptedBuffer, originalFilename };
}

module.exports = {
    encryptBuffer,
    decryptBuffer,
    encryptFileWithName,
    verifyEncryptedFilename,
    decryptFileWithName
};