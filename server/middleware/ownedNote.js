const Note = require('../models/Note');

module.exports = async function ownedNote(req, res, next) {
  const note = await Note.findOne({_id: req.params.id, userId: req.user.userId})
    .select('-passages -original -lease');
  if (!note) return res.status(404).json({error: 'Note not found.'});
  req.note = note;
  next();
};
