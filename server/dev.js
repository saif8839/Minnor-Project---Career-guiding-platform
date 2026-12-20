// Local development must never inherit production mode from the shell or .env.
process.env.NODE_ENV = 'development';
require('./index');
