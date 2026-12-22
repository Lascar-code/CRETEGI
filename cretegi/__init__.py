"""CRETEGI podcast production system. Claude decides, these scripts execute, measurements verify."""
import os

# The speech libraries report usage to their makers by default. Switched off here, before any of them loads.
os.environ.update(PYANNOTE_METRICS_ENABLED="false", HF_HUB_DISABLE_TELEMETRY="1", DO_NOT_TRACK="1")
