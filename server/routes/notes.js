const router = require('express').Router();
const multer = require('multer');
const Note = require('../models/Note');
const owned = require('../middleware/ownedNote');
const types = new Map([
  ['application/pdf', 'pdf'], ['text/plain', 'typed'], ['image/jpeg', 'image'], ['image/png', 'image'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx']
]);
const upload = multer({limits: {fileSize: 5*1024*1024, files: 1, fields: 4, fieldSize: 250000}});
router.use(require('../middleware/auth'));
router.get('/', async (req, res) => res.json(await Note.find({userId: req.user.userId})
  .select('title topicLabel subject status createdAt error').sort({createdAt:-1})));
router.post('/', upload.single('file'), async (req, res) => {
  const {title, subject, text} = req.body;
  if (typeof title !== 'string' || !title.trim() || title.length > 200 || (subject && (typeof subject !== 'string' || subject.length > 100)))
    return res.status(400).json({error:'Enter a title and a subject of at most 100 characters.'});
  if (req.file ? !types.has(req.file.mimetype) : typeof text !== 'string' || !text.trim() || text.length > 250000)
    return res.status(400).json({error:'Use text, PDF, DOCX, PNG or JPEG (up to 5 MiB).'});
  const uploadKey = req.get('Idempotency-Key');
  if (uploadKey && uploadKey.length > 100) return res.sendStatus(400);
  const userId = req.user.userId;
  const data = {userId, uploadKey, title, subject, sourceType: types.get(req.file?.mimetype) || 'typed',
    mime:req.file?.mimetype, original:req.file?.buffer, rawText:text, status:'queued'};
  let note;
  try { note = await Note.create(data); }
  catch (err) {
    if (err.code !== 11000 || !uploadKey) throw err;
    note = await Note.findOne({userId, uploadKey});
  }
  res.status(202).json({noteId:note.id, status:note.status});
});
router.get('/search', async (req,res) => {
  const {q,subject,topic} = req.query;
  if (typeof q !== 'string' || !q.trim() || q.length > 1000 || (subject && typeof subject !== 'string') || (topic && typeof topic !== 'string')) return res.sendStatus(400);
  res.json(await require('../services/retrieve').retrieve(req.user.userId,q,topic,subject));
});
router.get('/:id', owned, (req, res) => res.json(req.note));
router.get('/:id/original', owned, async (req, res) => {
  const note = await Note.findOne({_id:req.note.id,userId:req.user.userId}).select('+original');
  if (!note?.original) return res.sendStatus(404);
  res.set({'Content-Type':note.mime,'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}).send(note.original);
});
router.post('/:id/retry', owned, async (req,res) => {
  await Note.updateOne({_id:req.note.id,userId:req.user.userId,status:'failed'},
    {$set:{status:'queued',error:''}});
  res.json({noteId:req.note.id});
});
router.patch('/:id/pages/:page', owned, async (req,res) => {
  const page = Number(req.params.page);
  const {text,revision} = req.body;
  const pages = [...req.note.pages];
  if (!Number.isInteger(revision) || !Number.isInteger(page) || page < 1 || page > pages.length || typeof text !== 'string' || !text.trim()) return res.sendStatus(400);
  pages[page-1] = text;
  if (pages.join('').length > 250000) return res.sendStatus(413);
  const result = await Note.updateOne({_id:req.note.id,userId:req.user.userId, revision, status:{$in:['ready','failed']}},
    {$set:{pages,status:'queued',error:''},$inc:{revision:1},$unset:{passages:1}});
  if (!result.modifiedCount) return res.status(409).json({error:'This note changed. Reload the page and retry.'});
  res.status(202).json({status:'queued'});
});
module.exports = router;
