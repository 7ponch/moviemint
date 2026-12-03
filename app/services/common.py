from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError


def title_matches(model, q):
    """Search a film or series by its original title or its Russian / Kazakh title from TMDB."""
    return or_(
        model.title.icontains(q, autoescape=True),
        *(model.translations[lang]["title"].astext.icontains(q, autoescape=True) for lang in ("ru", "kk")),
    )


def commit_or_409(db, detail):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=detail)
