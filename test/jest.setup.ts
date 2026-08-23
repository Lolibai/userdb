// Point config at a file that does not exist so unit tests never pick up the
// real .env / .env.dev credentials.
process.env.ENV_FILE = '.env.test'
delete process.env.DATABASE_URL
delete process.env.DATABASE_URL_MIGRATIONS
delete process.env.JWT_SECRET
delete process.env.PORT
