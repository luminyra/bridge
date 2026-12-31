// A provider's own proxy URL may hold a password. weir shows it masked and
// keeps the stored one when the URL comes back like that; an older weir
// shows it as it is, and would store the mask.
const mask = "***";
const userinfo = /^([^/]*:\/\/[^/?#:@]*:)([^/?#]+)(@[^/?#@]*.*)$/s;

// maskProxy is a proxy URL without its password.
export const maskProxy = (url: string) => url.replace(userinfo, (_, head: string, _password: string, tail: string) => head + mask + tail);

// needsPassword says that a proxy URL was changed around the masked password:
// weir would not know which one is meant.
export const needsPassword = (url: string, before: string) => url.trim() !== before && userinfo.exec(url.trim())?.[2] === mask;
