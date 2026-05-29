const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const schema = new mongoose.Schema({ name: String });
schema.pre('save', async function (next) {
  console.log('in hook', typeof next);
  if (typeof next === 'function') next();
  else console.log('next is not a function');
});

const Model = mongoose.model('Test', schema);

async function run() {
  const mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
  try {
    const doc = new Model({ name: 'test' });
    await doc.save();
    console.log('saved successfully');
  } catch(e) {
    console.error('error:', e.message);
  }
  await mongoose.disconnect();
}
run();
