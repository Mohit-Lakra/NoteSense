const {randomUUID} = require('node:crypto');
const Note = require('../models/Note');
const call = require('./aiClient');
const {dot} = require('./retrieve');

async function assignTopic(note, index) {
  // Incremental nearest-centroid grouping within this student's subject.
  let label = index.topic;
  let threshold = 0.64;
  const siblings = Note.find({userId:note.userId, subject:note.subject || null, _id:{$ne:note._id},
    status:'ready',embeddingModel:index.model}).select('topicLabel +centroid').lean().cursor();
  for await (const other of siblings) {
    if(!other.centroid?.length)continue;
    const similarity=dot(index.centroid,other.centroid);
    if(similarity>threshold) {threshold=similarity;label=other.topicLabel;}
  }
  return label;
}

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
    const topicLabel = await assignTopic(note,index);
    await Note.updateOne(claim, {$set: {centroid:index.centroid, practice:index.practice, passages: index.passages, embeddingModel: index.model,
      topicLabel, status: 'ready', error: ''}, $unset: {lease: 1, leaseUntil: 1}});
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
