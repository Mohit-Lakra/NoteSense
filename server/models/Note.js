const mongoose = require('mongoose');
const NoteSchema = new mongoose.Schema({
  userId: {type: mongoose.Schema.Types.ObjectId, required: true, index: true},
  title: {type: String, required: true, maxlength: 200},
  subject: {type: String, maxlength: 100},
  topicLabel: String,
  topicId: {type: mongoose.Schema.Types.ObjectId, ref: 'Topic'},
  sourceType: String, rawText: String, ocrConfidence: Number, fileUrl: String,
  mime: String, original: {type: Buffer, select: false},
  uploadKey: String,
  pages: [String],
  passages: {type: [mongoose.Schema.Types.Mixed], select: false},
  practice: [mongoose.Schema.Types.Mixed],
  centroid: {type: [Number], select: false},
  embeddingModel: String,
  revision: {type: Number, default: 1},
  status: {type: String, enum: ['queued','processing','ready','failed'], index: true},
  error: String, lease: String, leaseUntil: Date,
  createdAt: {type: Date, default: Date.now}
});
NoteSchema.index({userId: 1, uploadKey: 1}, {unique: true, partialFilterExpression: {uploadKey: {$type: 'string'}}});
module.exports = mongoose.model('Note', NoteSchema);
