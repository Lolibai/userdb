/**
 * What the token carries. Deliberately minimal: the previous implementation
 * signed the entire user row, password hash included.
 */
export interface JwtPayload {
  sub: string
  name: string
}
