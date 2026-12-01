"""Production WSGI entrypoint for BGClear Studio Pro (leaves app.py untouched)."""

import app as studio_app


def create_application():
    """Initialize SQLite telemetry DB and default sample session cleanly."""
    studio_app.init_db()
    sample_data = studio_app.generate_default_sample()
    studio_app.history_manager.clear()
    studio_app.active_session["source_bytes"] = sample_data
    studio_app.active_session["cutout_bytes"] = None
    studio_app.active_session["current_filename"] = "portrait.jpg"
    return studio_app.app


app = create_application()
