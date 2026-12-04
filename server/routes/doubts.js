const router = require('express').Router();
const Doubt = require('../models/Doubt');
const call = require('../services/aiClient');
const {retrieve} = require('../services/retrieve');
router.use(require('../middleware/auth'));
router.get('/', async (req,res) => res.json(await Doubt.find({userId:req.user.userId}).sort({createdAt:-1})));
router.post('/', async (req,res) => {
  const {question,topic} = req.body;
  if (typeof question !== 'string' || !question.trim() || question.length > 1000 ||
      (topic && typeof topic !== 'string')) return res.sendStatus(400);
  const matches = await retrieve(req.user.userId,question,topic);
  const result = await call('answer',{question,excerpts:matches.map(m=>m.snippet)});
  const citations = result.indices.map(i=>matches[i]);
  const record = await Doubt.create({userId:req.user.userId,question,answer:result.answer,citations,grounded:citations.length>0});
  res.json(record);
});
module.exports = router;
