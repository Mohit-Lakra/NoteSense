from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from pipelines.document_parser import extract_pages

router = APIRouter()


class DocumentInput(BaseModel):
    file_base64: str = Field(max_length=7000000)
    mimetype: str


@router.post("/parse")
def parse(req: DocumentInput):
    try:
        return {"pages": extract_pages(req.file_base64, req.mimetype)}
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


from pipelines.embeddings import MODEL, encode, index_pages


class IndexInput(BaseModel):
    pages: list[str] = Field(min_length=1, max_length=50)


class Query(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


@router.post('/index')
def index(req: IndexInput):
    try:
        return index_pages(req.pages)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post('/query')
def query(req: Query):
    return {'vector': encode([req.text])[0].tolist(), 'model': MODEL}
