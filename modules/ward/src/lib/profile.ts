// Ward stores either a URL or an application-defined key. It does not host the picture.
export function validPicture(value: string): boolean {
  if (!value) return true;
  if (!value.startsWith("https://")) return value.length <= 512 && value.split("/").every((part) => /^[a-z0-9._~-]+$/i.test(part) && part !== "." && part !== "..");
  return value.length <= 2000 && /^[a-z0-9._~:/?#[\]@!$&'()*+,;=%-]+$/i.test(value) && !/%(?![0-9a-f]{2})/i.test(value) && !!safeURL(value);
}

function safeURL(value: string): URL | undefined {
  if (!/^https?:\/\/[^/?#@]+(?:[/?#]|$)/i.test(value) || !URL.canParse(value)) return;
  const url = new URL(value);
  return url.hostname && !url.username && !url.password ? url : undefined;
}

export function validPictureTemplate(value: string): boolean {
  if (!value) return true;
  const [prefix, suffix, extra] = value.split("{key}");
  if (value.length > 2000 || suffix === undefined || extra !== undefined || !/^https?:\/\/[^/?#]+[/?]/i.test(prefix)) return false;
  const text = prefix + "key" + suffix;
  if (/[^\x21-\x7e]|["<>\\^`{|}#]|%(?![0-9a-f]{2})/i.test(text)) return false;
  const url = safeURL(text);
  return !!url && (url.protocol === "https:" || (url.protocol === "http:" && /^(localhost|127(?:\.\d+){3}|\[::1\])$/i.test(url.hostname)));
}

export function pictureSource(picture: string, template?: string) {
  if (!picture || !validPicture(picture)) return;
  if (picture.startsWith("https://")) return picture;
  if (template && validPictureTemplate(template)) return template.replace("{key}", picture);
}
