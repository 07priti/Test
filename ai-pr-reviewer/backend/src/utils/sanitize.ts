export function sanitizeString(input: string, maxLength: number = 500): string {
    return input.trim().slice(0, maxLength);
}

export function sanitizeUrl(input: string): string {
    const trimmed = input.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
        throw new Error('URL must start with http:// or https://');
    }
    return trimmed.slice(0, 2048);
}

export function stripHtml(input: string): string {
    return input.replace(/<[^>]*>/g, '');
}
