import secrets
from datetime import timedelta
from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView
from apps.audit.services import record_audit_event
from .models import PasswordResetToken
from .serializers import (
    ChangePasswordSerializer,
    CustomTokenObtainPairSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    UserSummarySerializer,
)

User = get_user_model()


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        refresh = RefreshToken.for_user(user)
        record_audit_event(
            organization=user.organization,
            actor=user,
            action='auth.registered',
            resource_type='user',
            resource_id=str(user.id),
            request=request,
        )
        return Response(
            {
                'access': str(refresh.access_token),
                'refresh': str(refresh),
                'user': UserSummarySerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    permission_classes = [permissions.AllowAny]
    serializer_class = CustomTokenObtainPairSerializer

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK and isinstance(response.data, dict):
            user_data = response.data.get('user') or {}
            user_obj = User.objects.filter(id=user_data.get('id')).select_related('organization').first()
            if user_obj:
                record_audit_event(
                    organization=user_obj.organization,
                    actor=user_obj,
                    action='auth.login',
                    resource_type='user',
                    resource_id=str(user_obj.id),
                    request=request,
                )
        return response


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception:
                pass
        record_audit_event(
            organization=request.user.organization,
            actor=request.user,
            action='auth.logout',
            resource_type='user',
            resource_id=str(request.user.id),
            request=request,
        )
        return Response({'detail': 'Logged out cleanly.'}, status=status.HTTP_200_OK)


class ProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSummarySerializer(request.user).data)

    def patch(self, request):
        serializer = UserSummarySerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request.user.check_password(serializer.validated_data['current_password']):
            return Response(
                {'detail': 'Current password is incorrect.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password'])
        return Response({'detail': 'Password updated successfully.'})


class PasswordResetRequestView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].strip().lower()
        user = User.objects.filter(email__iexact=email).first()

        response_payload = {
            'detail': 'If an account exists for that email, a password reset token has been generated.'
        }
        if user:
            raw_token = secrets.token_urlsafe(32)
            PasswordResetToken.objects.create(
                user=user,
                token=raw_token,
                expires_at=timezone.now() + timedelta(hours=1),
            )
            if settings.DEBUG:
                # Only expose token in DEBUG mode for local testing without SMTP
                response_payload['dev_reset_token'] = raw_token
        return Response(response_payload, status=status.HTTP_200_OK)


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reset_record = PasswordResetToken.objects.filter(
            token=serializer.validated_data['token']
        ).select_related('user').first()

        if not reset_record or not reset_record.is_valid:
            return Response(
                {'detail': 'Invalid or expired reset token.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = reset_record.user
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])
        reset_record.used_at = timezone.now()
        reset_record.save(update_fields=['used_at'])

        return Response({'detail': 'Password has been reset successfully.'})
