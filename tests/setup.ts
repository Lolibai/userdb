// Point config at a file that does not exist so unit tests never pick up the
// real .env / .env.dev credentials. dotenv simply finds nothing to inject.
process.env.ENV_FILE = '.env.test'
delete process.env.MONGO_URI
delete process.env.MONGO_DB
delete process.env.PORT
