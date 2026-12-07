"""Fill the database with demo users, playlists and reviews for presentations.

    python -m scripts.seed_demo            # create demo data (safe to run twice)
    python -m scripts.seed_demo --remove   # delete every demo user and everything they made

All demo accounts share DEMO_PASSWORD and use the @demo.moviemint.local email domain.
"""
import argparse
import random
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.database import SessionLocal
from app.models import Movie, Playlist, Review, User
from app.models.community import ReviewComment
from app.schemas.playlist import PlaylistCreate, PlaylistItemCreate
from app.schemas.reviews import ReviewCreate
from app.schemas.watchlist import WatchlistCreate
from app.security import hash_password
from app.services import community_service, movie_service, playlist_service, review_service, watchlist_service

DEMO_DOMAIN = "demo.moviemint.local"
DEMO_PASSWORD = "DemoMint2026"

USERS = [
    ("arman_kino", 900),
    ("alina.watches", 650),
    ("dmitry_noir", 1200),
    ("aigerim_k", 300),
    ("max_scifi", 480),
]

PLAYLISTS = [
    ("arman_kino", "Классика, которую стыдно не видеть", "gold",
     "Фильмы, на которых выросло всё современное кино. Начните с «12 разгневанных мужчин» — полтора часа в одной комнате, и не оторваться.",
     [(14, "Лучший фильм про одну комнату"), (10, ""), (37, "Отсюда пошли все командные боевики"),
      (269, ""), (16, "Тяжело, но обязательно"), (261, ""), (267, "Тихий, но бьёт сильнее всех")]),
    ("alina.watches", "Аниме, после которого плачешь", "rose",
     "Держите салфетки рядом. Порядок — от «немного грустно» до «я не в порядке».",
     [(21, "Для разогрева"), (27, ""), (219, ""), (51, "Про травлю и прощение"),
      (77, ""), (226, "Короткий, но разрушительный"), (39, "Смотреть один раз в жизни")]),
    ("max_scifi", "Фантастика, которая ломает мозг", "cyan",
     "Время, сны, память и пустыня Арракиса. Всё, после чего хочется читать Википедию до трёх ночи.",
     [(26, "Саундтрек Циммера — половина фильма"), (60, ""), (92, ""), (302, ""),
      (143, "Смотреть только на большом экране"), (394, "Лучше ничего не знать заранее"), (395, ""), (439, "Для терпеливых")]),
    ("dmitry_noir", "Криминал и тёмная сторона", "coral",
     "Мафия, маньяки и люди, которые слишком далеко зашли. Корейский блок в конце — обязательно.",
     [(12, ""), (36, ""), (29, "Диалоги лучше любого экшена"), (57, "Финал не забудете"),
      (262, ""), (28, ""), (407, "Лучший детектив Пон Джун Хо"), (205, "")]),
    ("aigerim_k", "Для уютного вечера", "mint",
     "Когда хочется чая, пледа и чтобы всё закончилось хорошо.",
     [(33, ""), (87, "Смеялась и плакала одновременно"), (223, ""), (211, ""),
      (221, "Лучший новогодний мультфильм"), (215, ""), (398, "Новозеландский юмор — отдельный жанр")]),
]

# (author, movie_id, rating, text, has_spoiler, days_ago)
REVIEWS = [
    ("max_scifi", 26, 10, "Пересматриваю каждый год и каждый раз замечаю новое. Сцена с волнами на планете Миллер — "
     "лучшая демонстрация относительности времени в кино. А сцена с видеосообщениями после неё просто уничтожает.", False, 24),
    ("arman_kino", 26, 8, "Визуально и по звуку — шедевр. Но последние полчаса с книжной полкой мне показались слишком "
     "сентиментальными для такого научного фильма.", False, 20),
    ("aigerim_k", 26, 9, "Смотрела в кино на IMAX, до сих пор мурашки от органа. Это фильм не про космос, а про отца и дочь.", False, 11),
    ("dmitry_noir", 28, 10, "Пон Джун Хо снял идеальный фильм: первая половина — комедия, вторая — триллер, а в итоге — "
     "очень злое кино про классовое неравенство. Сцена с ливнем и затопленным полуподвалом — гениальна.", False, 30),
    ("alina.watches", 28, 9, "Ни одной лишней сцены. Каждая лестница в фильме что-то значит.", False, 15),
    ("arman_kino", 10, 10, "Фильм про надежду, который не стареет. Морган Фриман за кадром — лучший рассказчик в истории кино.", False, 40),
    ("aigerim_k", 10, 10, "Финальная сцена на пляже — я плакала. Один из немногих фильмов, где ожидание действительно окупается.", False, 9),
    ("arman_kino", 14, 10, "Двенадцать человек, одна комната, никакого экшена — и это напряжённее большинства триллеров. "
     "Учебник по тому, как писать диалоги.", False, 33),
    ("alina.watches", 21, 10, "Миядзаки в лучшей форме. Каждый кадр можно повесить на стену. Безликий — мой любимый персонаж.", False, 27),
    ("alina.watches", 39, 9, "Самый грустный мультфильм, который я видела. Поставила бы 10, но пересматривать больше не смогу.", False, 18),
    ("alina.watches", 27, 9, "Красиво до неприличия, а саундтрек RADWIMPS слушаю до сих пор.", False, 6),
    ("max_scifi", 143, 9, "Вильнёв построил мир, в который веришь. Звук и масштаб — как будто тебя самого придавило песком. "
     "Немного не хватило времени Фейд-Рауте.", False, 14),
    ("max_scifi", 92, 8, "Устарели только спецэффекты в паре сцен, идеи — ни капли. Особенно сейчас, когда все спорят про ИИ.", False, 4),
    ("dmitry_noir", 12, 10, "Сцена крещения в финале — лучший монтаж в истории. Аль Пачино за один фильм превращается в другого человека.", True, 36),
    ("dmitry_noir", 57, 9, "Мрачно, дождливо и безнадёжно — как и должно быть. Финал с коробкой знают все, но он работает всё равно.", True, 22),
    ("dmitry_noir", 407, 9, "Детектив, где нет удовлетворения от разгадки, и именно поэтому он запоминается. Последний взгляд в камеру — мороз по коже.", False, 8),
    ("aigerim_k", 87, 10, "Самый тёплый фильм про дружбу. Сцена с танцем под Earth, Wind & Fire — пересматриваю отдельно.", False, 3),
    ("aigerim_k", 223, 9, "«Помни меня» в конце — и весь зал в слезах. Пиксар знает, куда бить.", False, 2),
    ("max_scifi", 60, 7, "Идея с уровнями снов крутая, но первая половина — сплошная экспозиция. Зато волчок в конце до сих пор обсуждаем.", False, 1),
]

# (author, review author, movie_id, text)
COMMENTS = [
    ("arman_kino", "max_scifi", 26, "Согласен про волны, но книжная полка всё-таки перебор)"),
    ("max_scifi", "arman_kino", 26, "Без полки не было бы смысла всего фильма! Это же петля."),
    ("alina.watches", "dmitry_noir", 28, "Про лестницы — да! Их там столько, что можно отдельный разбор писать."),
    ("aigerim_k", "alina.watches", 39, "Я тоже не смогу пересмотреть. Но все должны увидеть хотя бы раз."),
    ("dmitry_noir", "arman_kino", 14, "Генри Фонда тут лучший. Добавил в свой список."),
]

FOLLOWS = [
    ("arman_kino", "dmitry_noir"), ("arman_kino", "max_scifi"),
    ("alina.watches", "aigerim_k"), ("alina.watches", "arman_kino"),
    ("dmitry_noir", "arman_kino"), ("dmitry_noir", "alina.watches"),
    ("aigerim_k", "alina.watches"), ("aigerim_k", "max_scifi"), ("aigerim_k", "arman_kino"),
    ("max_scifi", "dmitry_noir"), ("max_scifi", "aigerim_k"),
]


def _ago(days, hours=0):
    return datetime.now(timezone.utc) - timedelta(days=days, hours=hours)


def _demo_users(db):
    return db.scalars(select(User).where(User.email.like(f"%@{DEMO_DOMAIN}"))).all()


def seed():
    rng = random.Random(42)
    with SessionLocal() as db:
        if _demo_users(db):
            print("Demo data already exists. Run with --remove first to recreate it.")
            return 0

        missing = {mid for _, _, _, _, items in PLAYLISTS for mid, _ in items} | {r[1] for r in REVIEWS}
        missing -= set(db.scalars(select(Movie.id).where(Movie.id.in_(missing))).all())
        if missing:
            print(f"Movies not found in this database: {sorted(missing)}", file=sys.stderr)
            return 1

        users = {}
        for i, (name, xp) in enumerate(USERS):
            user = User(username=name, email=f"{name.replace('.', '_')}@{DEMO_DOMAIN}",
                        password_hash=hash_password(DEMO_PASSWORD), xp=xp, created_at=_ago(60 + i * 7))
            db.add(user)
            users[name] = user
        db.commit()

        reviews = {}
        for author, movie_id, rating, text, spoiler, days in REVIEWS:
            user = users[author]
            if not watchlist_service.is_watched(db, user.id, movie_id):
                watchlist_service.add_item(db, user.id, WatchlistCreate(movie_id=movie_id, status="watched"))
            review = review_service.create_review(
                db, movie_id, user.id, ReviewCreate(rating=rating, text=text, has_spoiler=spoiler))
            review.created_at = _ago(days, rng.randint(0, 20))
            reviews[(author, movie_id)] = review
        db.commit()

        playlists = []
        for author, title, color, description, items in PLAYLISTS:
            user = users[author]
            playlist_id = playlist_service.create(db, user, PlaylistCreate(title=title, description=description, color=color))["id"]
            for movie_id, note in items:
                playlist_service.add_item(db, playlist_id, user, PlaylistItemCreate(movie_id=movie_id, note=note))
            db.get(Playlist, playlist_id).created_at = _ago(rng.randint(5, 35))
            playlists.append((playlist_id, author))
        db.commit()

        for follower, followee in FOLLOWS:
            community_service.follow_user(db, users[follower], users[followee].id)

        for playlist_id, owner in playlists:
            for name, user in users.items():
                if name != owner and rng.random() < 0.75:
                    playlist_service.like(db, playlist_id, user)

        for (author, _), review in reviews.items():
            for name, user in users.items():
                if name != author and rng.random() < 0.5:
                    community_service.like_review(db, user, review.id)

        for i, (author, review_author, movie_id, text) in enumerate(COMMENTS):
            review = reviews[(review_author, movie_id)]
            db.add(ReviewComment(review_id=review.id, user_id=users[author].id, text=text,
                                 created_at=review.created_at + timedelta(hours=3 + i)))
        db.commit()

        print(f"Created {len(users)} users, {len(playlists)} playlists, {len(reviews)} reviews, "
              f"{len(COMMENTS)} comments. Password for every demo account: see DEMO_PASSWORD in this script.")
        return 0


def remove():
    with SessionLocal() as db:
        users = _demo_users(db)
        if not users:
            print("No demo data found.")
            return 0
        ids = [u.id for u in users]
        movie_ids = set(db.scalars(select(Review.movie_id).where(Review.user_id.in_(ids))).all())
        for user in users:
            db.delete(user)
        db.flush()
        for movie_id in movie_ids:
            movie_service.recalculate_rating(db, movie_id)
        db.commit()
        print(f"Removed {len(ids)} demo users with their reviews, playlists, likes and comments.")
        return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--remove", action="store_true", help="delete all demo users and their content")
    args = parser.parse_args()
    return remove() if args.remove else seed()


if __name__ == "__main__":
    sys.exit(main())
