"""The HTTP API. Locked: the website and the mobile app depend on it."""

import time
from contextlib import closing

from microweb import App, HTTPError

from app.dashboard import dashboard
from app.db import Full, NotFound, TooLate, connect
from app.reservations import cancel, reserve
from app.sessions import get_session, list_sessions


def create_app(path, clock=time.time):
    app = App("reservations")

    def user_of(req):
        user = req.headers.get("X-User")
        if not user:
            raise HTTPError(401, "missing_user")
        return user

    @app.errorhandler(NotFound)
    @app.errorhandler(Full)
    @app.errorhandler(TooLate)
    def on_error(exc):
        return {"error": exc.error, "message": str(exc)}, exc.status

    @app.route("/sessions")
    def sessions(req):
        with closing(connect(path)) as db:
            return {"sessions": list_sessions(db, clock())}

    @app.route("/sessions/<int:session_id>")
    def session(req, session_id):
        with closing(connect(path)) as db:
            return get_session(db, session_id)

    @app.route("/sessions/<int:session_id>/reservations", methods=["POST"])
    def make_reservation(req, session_id):
        with closing(connect(path)) as db:
            answer = reserve(db, user_of(req), session_id, clock())
        return answer, 201 if answer["created"] else 200

    @app.route("/reservations/<int:reservation_id>", methods=["DELETE"])
    def cancel_reservation(req, reservation_id):
        with closing(connect(path)) as db:
            return cancel(db, user_of(req), reservation_id, clock())

    @app.route("/me/reservations")
    def my_reservations(req):
        with closing(connect(path)) as db:
            return {"reservations": dashboard(db, user_of(req), clock())}

    return app
