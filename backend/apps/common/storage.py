import os
from pathlib import Path
from django.conf import settings
from django.core import signing
from django.core.files.storage import FileSystemStorage


class PrivateLocalStorage(FileSystemStorage):
    """Private filesystem storage outside public static routes."""

    def __init__(self, *args, **kwargs):
        super().__init__(location=settings.PRIVATE_MEDIA_ROOT, *args, **kwargs)


private_storage = PrivateLocalStorage()


def save_private_file(relative_path: str, content_bytes: bytes) -> str:
    """Persist file bytes privately to S3 (when configured) or local private_media."""
    if settings.STORAGE_BACKEND == 's3' and settings.AWS_STORAGE_BUCKET_NAME:
        import boto3
        s3 = boto3.client(
            's3',
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            endpoint_url=settings.AWS_S3_ENDPOINT_URL,
        )
        s3.put_object(
            Bucket=settings.AWS_STORAGE_BUCKET_NAME,
            Key=relative_path,
            Body=content_bytes,
            ServerSideEncryption='AES256',
        )
        return relative_path

    full_path = Path(settings.PRIVATE_MEDIA_ROOT) / relative_path
    full_path.parent.mkdir(parents=True, exist_ok=True)
    full_path.write_bytes(content_bytes)
    return relative_path


def read_private_file(relative_path: str) -> bytes:
    if settings.STORAGE_BACKEND == 's3' and settings.AWS_STORAGE_BUCKET_NAME:
        import boto3
        s3 = boto3.client(
            's3',
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            endpoint_url=settings.AWS_S3_ENDPOINT_URL,
        )
        obj = s3.get_object(Bucket=settings.AWS_STORAGE_BUCKET_NAME, Key=relative_path)
        return obj['Body'].read()

    full_path = Path(settings.PRIVATE_MEDIA_ROOT) / relative_path
    return full_path.read_bytes()


def delete_private_file(relative_path: str) -> None:
    if not relative_path:
        return
    if settings.STORAGE_BACKEND == 's3' and settings.AWS_STORAGE_BUCKET_NAME:
        import boto3
        s3 = boto3.client(
            's3',
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            endpoint_url=settings.AWS_S3_ENDPOINT_URL,
        )
        s3.delete_object(Bucket=settings.AWS_STORAGE_BUCKET_NAME, Key=relative_path)
        return

    full_path = Path(settings.PRIVATE_MEDIA_ROOT) / relative_path
    if full_path.exists() and full_path.is_file():
        os.remove(full_path)


def generate_signed_download_token(resource_id: str, organization_id: str) -> str:
    payload = {'resource_id': str(resource_id), 'org_id': str(organization_id)}
    return signing.dumps(payload, salt='recruitai-private-download')


def verify_signed_download_token(token: str) -> dict:
    return signing.loads(
        token,
        salt='recruitai-private-download',
        max_age=settings.SIGNED_URL_EXPIRY_SECONDS,
    )


def generate_s3_presigned_url(relative_path: str) -> str | None:
    if settings.STORAGE_BACKEND != 's3' or not settings.AWS_STORAGE_BUCKET_NAME:
        return None
    import boto3
    s3 = boto3.client(
        's3',
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        region_name=settings.AWS_S3_REGION_NAME,
        endpoint_url=settings.AWS_S3_ENDPOINT_URL,
    )
    return s3.generate_presigned_url(
        'get_object',
        Params={'Bucket': settings.AWS_STORAGE_BUCKET_NAME, 'Key': relative_path},
        ExpiresIn=settings.SIGNED_URL_EXPIRY_SECONDS,
    )
