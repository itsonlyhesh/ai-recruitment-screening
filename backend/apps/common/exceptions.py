import logging
from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status

logger = logging.getLogger(__name__)


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is not None:
        detail = response.data
        message = 'Request error'
        if isinstance(detail, dict):
            if 'detail' in detail:
                message = str(detail['detail'])
            else:
                parts = []
                for field, errs in detail.items():
                    if isinstance(errs, list) and errs:
                        parts.append(f'{field}: {errs[0]}')
                    elif errs:
                        parts.append(f'{field}: {errs}')
                if parts:
                    message = ' '.join(parts)
        elif isinstance(detail, list) and detail:
            message = str(detail[0])
        response.data = {
            'error': True,
            'status_code': response.status_code,
            'message': message,
            'details': detail,
        }
        return response

    logger.exception('Unhandled API exception', exc_info=exc)
    return Response(
        {
            'error': True,
            'status_code': status.HTTP_500_INTERNAL_SERVER_ERROR,
            'message': 'An unexpected internal server error occurred.',
        },
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
