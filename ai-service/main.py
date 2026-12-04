import os
import secrets
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException

load_dotenv()


def authenticate(x_internal_key: str = Header(default="")):
    key = os.getenv("INTERNAL_API_KEY")
    if not key or not secrets.compare_digest(key, x_internal_key):
        raise HTTPException(403, "Invalid service credentials.")


from routers import embed, ask

app = FastAPI(title="NoteSense study service")
for module in (embed, ask):
    app.include_router(module.router, prefix="/internal", dependencies=[Depends(authenticate)])


@app.get("/health")
def health():
    return {"ready": True}
