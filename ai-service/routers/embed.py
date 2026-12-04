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

