from django.conf import settings
from django.db import connection
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthCheckView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request):
        db_ok = True
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
        except Exception:
            db_ok = False

        return Response(
            {
                'status': 'healthy' if db_ok else 'degraded',
                'database': 'connected' if db_ok else 'error',
                'database_engine': connection.vendor,
                'ai_provider_configured': bool(settings.OPENAI_API_KEY),
                'ai_model': settings.OPENAI_MODEL,
                'celery_eager_mode': settings.CELERY_TASK_ALWAYS_EAGER,
                'storage_backend': settings.STORAGE_BACKEND,
            },
            status=status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE,
        )
