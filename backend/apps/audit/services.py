from .models import AuditLog


def _get_client_ip(request):
    if not request:
        return None
    xff = request.META.get('HTTP_X_FORWARDED_FOR')
    if xff:
        return xff.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def record_audit_event(
    *,
    organization,
    actor,
    action: str,
    resource_type: str,
    resource_id: str = '',
    metadata: dict | None = None,
    request=None,
):
    return AuditLog.objects.create(
        organization=organization,
        actor=actor if getattr(actor, 'is_authenticated', False) else None,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id),
        metadata=metadata or {},
        ip_address=_get_client_ip(request),
    )
