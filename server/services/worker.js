const {randomUUID} = require('node:crypto');
const Note = require('../models/Note');
const call = require('./aiClient');

async function processNext() {
  const lease = randomUUID();
  const note = await Note.findOneAndUpdate({$or: [
    {status: 'queued'}, {status: 'processing', leaseUntil: {$lt: new Date()}}
  ]}, {$set: {lease, leaseUntil: new Date(Date.now()+600000), status: 'processing'}},
  {returnDocument: 'after', sort: {createdAt: 1}}).select('+original');
  if (!note) return false;
  const claim = {_id: note._id, lease};
  try {
    let pages = note.pages;
    if (!pages.length) {
      pages = note.original ? (await call('parse', {file_base64: note.original.toString('base64'), mimetype: note.mime})).pages : [note.rawText || ''];
    }
    // Keep transcripts available for correction even when indexing fails.
    await Note.updateOne(claim, {$set: {pages}});
    const index = await call('index', {pages});
    await Note.updateOne(claim, {$set: {practice:index.practice, passages: index.passages, embeddingModel: index.model,
      topicLabel: index.topic, status: 'ready', error: ''}, $unset: {lease: 1, leaseUntil: 1}});
  } catch (err) {
    await Note.updateOne(claim, {$set: {status: 'failed', error: err.message}, $unset: {lease: 1, leaseUntil: 1}});
  }
  return true;
}
module.exports = async function startWorker() {
  // Old versions stored extracted text without a rebuildable index.
  await Note.updateMany({status: {$in: ['ready','processing']}, embeddingModel: {$exists:false}, lease: {$exists:false}},
    {$set: {status:'queued', revision:1}});
  async function run() {
    let delay = 1200;
    try { if (await processNext()) delay = 0; }
    catch { console.error('Processing queue unavailable. Retrying.'); }
    setTimeout(run, delay).unref();
  }
  run();
};
