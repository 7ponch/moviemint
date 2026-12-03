from datetime import datetime
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Request

from app.database import get_db
from app.dependencies import get_current_user, get_optional_user, require_admin
from app.schemas.community import (
    CalendarOut,
    CollectionOut,
    CommentCreate,
    CommentOut,
    DiaryCreate,
    DiaryEntryOut,
    DiaryOut,
    DiaryUpdate,
    FeedItem,
    FollowState,
    FollowUserOut,
    LikeState,
    RatingHistogram,
    RelatedOut,
    ReportCreate,
    ReportPage,
    ReportResolve,
    TonightOut,
    UserBrief,
)
from app.services import (
    community_service,
    diary_service,
    extras_service,
    moderation_service,
    security_service,
)

router = APIRouter(tags=["community"])


# ---------- following people ----------

@router.put("/users/{user_id}/follow", response_model=FollowState)
def follow_user(user_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    return community_service.follow_user(db, current_user, user_id)


@router.delete("/users/{user_id}/follow", response_model=FollowState)
def unfollow_user(user_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    return community_service.unfollow_user(db, current_user, user_id)


@router.get("/users/{user_id}/followers", response_model=list[FollowUserOut])
def followers(user_id: int, viewer=Depends(get_optional_user), db=Depends(get_db)):
    return community_service.followers(db, user_id, viewer.id if viewer else None)


@router.get("/users/{user_id}/following", response_model=list[FollowUserOut])
def following(user_id: int, viewer=Depends(get_optional_user), db=Depends(get_db)):
    return community_service.following(db, user_id, viewer.id if viewer else None)


@router.get("/me/feed", response_model=list[FeedItem])
def feed(
    before: Optional[datetime] = None,
    limit: int = Query(default=community_service.FEED_PAGE, ge=1, le=60),
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    return community_service.feed(db, current_user, before, limit)


@router.get("/me/friends", response_model=list[UserBrief])
def friends(current_user=Depends(get_current_user), db=Depends(get_db)):
    ids = community_service.friend_ids(db, current_user.id)
    return [u for u in community_service.following(db, current_user.id) if u["id"] in ids]


@router.get("/me/suggested-users", response_model=list[UserBrief])
def suggested_users(current_user=Depends(get_current_user), db=Depends(get_db)):
    return community_service.suggested_users(db, current_user)


# ---------- review likes & comments ----------

@router.put("/reviews/{review_id}/like", response_model=LikeState)
def like_review(review_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    return community_service.like_review(db, current_user, review_id)


@router.delete("/reviews/{review_id}/like", response_model=LikeState)
def unlike_review(review_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    return community_service.unlike_review(db, current_user, review_id)


@router.get("/reviews/{review_id}/comments", response_model=list[CommentOut])
def list_comments(review_id: int, db=Depends(get_db)):
    return community_service.list_comments(db, review_id)


@router.post("/reviews/{review_id}/comments", response_model=CommentOut, status_code=201)
def add_comment(review_id: int, data: CommentCreate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return community_service.add_comment(db, current_user, review_id, data)


@router.delete("/comments/{comment_id}", status_code=204)
def delete_comment(comment_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    community_service.delete_comment(db, current_user, comment_id)


# ---------- reports & moderation ----------

@router.post("/reports", status_code=204)
def report(data: ReportCreate, current_user=Depends(get_current_user), db=Depends(get_db)):
    moderation_service.create_report(db, current_user, data)


@router.get("/admin/reports", response_model=ReportPage, dependencies=[Depends(require_admin)])
def admin_reports(
    status: Literal["open", "resolved", "dismissed", "all"] = "open",
    page: int = Query(default=1, ge=1),
    db=Depends(get_db),
):
    return moderation_service.list_reports(db, status, page)


@router.post("/admin/reports/{report_id}/resolve", status_code=204)
def resolve_report(report_id: int, data: ReportResolve, request: Request,
                   admin=Depends(require_admin), db=Depends(get_db)):
    moderation_service.resolve(db, admin, report_id, data, security_service.client_info(request))


# ---------- diary ----------

@router.get("/me/diary", response_model=DiaryOut)
def my_diary(
    year: Optional[int] = Query(default=None, ge=1888, le=2100),
    movie_id: Optional[int] = None,
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    return diary_service.diary(db, current_user.id, year, movie_id)


@router.post("/me/diary", response_model=DiaryEntryOut, status_code=201)
def add_diary(data: DiaryCreate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return diary_service.add_entry(db, current_user.id, data)


@router.patch("/me/diary/{entry_id}", response_model=DiaryEntryOut)
def update_diary(entry_id: int, data: DiaryUpdate, current_user=Depends(get_current_user), db=Depends(get_db)):
    return diary_service.update_entry(db, current_user.id, entry_id, data)


@router.delete("/me/diary/{entry_id}", status_code=204)
def delete_diary(entry_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    diary_service.delete_entry(db, current_user.id, entry_id)


# ---------- movie extras ----------

@router.get("/movies/{movie_id}/related", response_model=RelatedOut)
def related(movie_id: int, db=Depends(get_db)):
    return extras_service.related(db, movie_id)


@router.get("/movies/{movie_id}/ratings", response_model=RatingHistogram)
def ratings(movie_id: int, viewer=Depends(get_optional_user), db=Depends(get_db)):
    return extras_service.histogram(db, movie_id, viewer)


@router.get("/collections", response_model=list[CollectionOut])
def collections(db=Depends(get_db)):
    return extras_service.list_collections(db)


@router.get("/collections/{collection_id}", response_model=CollectionOut)
def collection(collection_id: int, db=Depends(get_db)):
    return extras_service.get_collection(db, collection_id)


@router.get("/calendar", response_model=CalendarOut)
def calendar(
    month: str = Query(pattern=r"^\d{4}-\d{2}$"),
    viewer=Depends(get_optional_user),
    db=Depends(get_db),
):
    return extras_service.calendar(db, month, viewer)


@router.get("/tonight", response_model=TonightOut)
def tonight(
    mood: Optional[Literal["light", "thrill", "scary", "deep", "romance", "epic", "mind"]] = None,
    max_runtime: Optional[int] = Query(default=None, ge=30, le=400),
    provider: list[str] = Query(default=[], max_length=10),
    friend: list[int] = Query(default=[], max_length=8),
    shuffle: bool = False,
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    providers = [p.strip()[:60] for p in provider if p.strip()]
    return extras_service.tonight(db, current_user, mood, max_runtime, providers, friend, shuffle)
