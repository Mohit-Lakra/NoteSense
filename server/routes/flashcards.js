const router = require('express').Router();
const Card = require('../models/Flashcard');
const Note = require('../models/Note');
const {updateSM2} = require('../services/sm2');
const crypto = require('node:crypto');

router.use(require('../middleware/auth'));
async function activeCards(userId, filter) {
  const cards = await Card.find({userId,...filter}).sort({nextReviewDate:1});
  const notes = await Note.find({userId,status:'ready',_id:{$in:cards.map(c=>c.noteId).filter(Boolean)}}).select('revision');
  const revisions = new Map(notes.map(n=>[n.id,n.revision]));
  return cards.filter(c=>!c.sourceRevision || revisions.get(String(c.noteId)) === c.sourceRevision);
}
router.get('/due', async (req,res) => res.json(await activeCards(req.user.userId,{nextReviewDate:{$lte:new Date()}})));
router.post('/generate', async (req,res) => {
  const {topic} = req.body;
  if (typeof topic !== 'string' || !topic) return res.sendStatus(400);
  const notes = Note.find({userId:req.user.userId,topicLabel:topic,status:'ready'}).select('practice revision').lean().cursor();
  let count = 0;
  for await (const note of notes) {
    for (const item of note.practice || []) {
      const id = crypto.createHash('sha256').update([note._id,note.revision,item.page,item.question].join('/')).digest('hex').slice(0,24);
      await Card.updateOne({_id:id,userId:req.user.userId},{$setOnInsert:{topicId:note._id,noteId:note._id,
        sourceRevision:note.revision,topic,...item}}, {upsert:true});
      count++;
    }
  }
  res.json({count});
});
router.get('/quiz', async (req,res) => {
  if (typeof req.query.topic !== 'string') return res.sendStatus(400);
  const cards = await activeCards(req.user.userId,{topic:req.query.topic});
  res.json(cards.slice(0,12).map(c=>({_id:c.id,question:c.question,version:c.__v||0})));
});
router.post('/:id/:action', async (req,res) => {
  const {quality,response,version} = req.body;
  const quiz = req.params.action === 'answer';
  if (!['answer','review'].includes(req.params.action)) return res.sendStatus(404);
  if (!Number.isInteger(version) || (quiz ? typeof response !== 'string' || response.length > 500 :
    !Number.isInteger(quality) || quality < 0 || quality > 5)) return res.sendStatus(400);
  const card = await Card.findOne({_id:req.params.id,userId:req.user.userId});
  if (!card) return res.sendStatus(404);
  if (card.sourceRevision && !await Note.exists({_id:card.noteId,userId:req.user.userId,status:'ready',revision:card.sourceRevision}))
    return res.status(409).json({error:'The source changed. Generate practice again.'});
  const correct = quiz && response.trim().toLowerCase() === card.answer.trim().toLowerCase();
  const schedule = updateSM2(quiz ? (correct ? 4 : 1) : quality, card.easinessFactor,card.repetitionNumber,card.intervalDays);
  if (quiz && !correct) schedule.nextReviewDate = new Date();
  const saved = await Card.findOneAndUpdate({_id:card.id,userId:req.user.userId,__v:version},
    {$set:{...schedule,lastReviewedAt:new Date()},$inc:{__v:1}},{returnDocument:'after'});
  if (!saved) return res.status(409).json({error:'This attempt was already recorded. Reload your cards.'});
  res.json({...saved.toObject(),correct});
});
module.exports = router;
