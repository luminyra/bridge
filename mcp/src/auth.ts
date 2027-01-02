import { type AuthInfo, OAuthError, OAuthErrorCode, type OAuthTokenVerifier } from "@modelcontextprotocol/server";
import { createRemoteJWKSet, customFetch, errors, type JWTPayload, jwtVerify } from "jose";

// Ward is not there to say whether a token is good, which is no reason to
// tell the client that it is bad.
export class WardUnavailable extends Error {}

type Fetch = (url: string, init: { headers: Headers; method: "GET"; redirect: "manual"; signal: AbortSignal }) => Promise<Response>;

// verifierFor checks the access tokens that ward issues for the app audience:
// RFC 9068 JWTs, signed with the keys at <issuer>/.well-known/jwks.json. The
// services check them again.
export function verifierFor(issuer: string, fetch: Fetch): (audience: string) => OAuthTokenVerifier {
  const keys = createRemoteJWKSet(new URL(issuer.replace(/\/$/, "") + "/.well-known/jwks.json"), { [customFetch]: fetch });
  return (audience) => ({
    async verifyAccessToken(token): Promise<AuthInfo> {
      let claims: JWTPayload;
      try {
        ({ payload: claims } = await jwtVerify(token, keys, { issuer, audience, typ: "at+jwt", algorithms: ["ES256", "EdDSA", "RS256"], requiredClaims: ["sub", "exp"] }));
      } catch (error) {
        // jose's messages name a claim or what is malformed, never its value.
        if (isRefusal(error)) throw new OAuthError(OAuthErrorCode.InvalidToken, error.message);
        throw new WardUnavailable("The keys of ward cannot be read", { cause: error });
      }
      return { token, clientId: audience, scopes: typeof claims.scope === "string" ? claims.scope.split(" ") : [], expiresAt: claims.exp, extra: { claims } };
    },
  });
}

function isRefusal(error: unknown): error is errors.JOSEError {
  return [errors.JWTClaimValidationFailed, errors.JWTExpired, errors.JWTInvalid, errors.JWSInvalid, errors.JWSSignatureVerificationFailed, errors.JWKSNoMatchingKey, errors.JWKSMultipleMatchingKeys, errors.JOSEAlgNotAllowed, errors.JOSENotSupported].some((kind) => error instanceof kind);
}
