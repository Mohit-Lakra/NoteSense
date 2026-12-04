const Note = require('../models/Note');
const call = require('./aiClient');

function dot(a, b) {
  if (a.length !== b.length) return 0;
  return a.reduce((sum, x, i) => sum + x * b[i], 0);
}
async function retrieve(userId, question, topic, subject) {
  const {vector, model} = await call('query', {text:question});
  const filter = {userId, status:'ready', embeddingModel:model};
  if (topic) filter.topicLabel = topic;
  if (subject) filter.subject = subject;
  let best = [];
  for await (const note of Note.find(filter).select('title revision +passages').lean().cursor()) {
    for (const passage of note.passages || []) {
      const score = dot(vector, passage.vector);
      if (score < (model === 'lexical' ? 0.20 : 0.35)) continue;
      best.push({noteId:note._id.toString(), title:note.title, revision:note.revision,
        page:passage.page, start:passage.start, end:passage.end, snippet:passage.text, score});
    }
    best = best.sort((a,b) => b.score-a.score).slice(0,5);
  }
  return best;
}
module.exports = {retrieve, dot};
