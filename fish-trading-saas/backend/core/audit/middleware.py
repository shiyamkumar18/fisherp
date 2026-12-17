import threading
import uuid

_audit_context = threading.local()

def get_audit_context():
    """Returns the current request context for auditing"""
    if not hasattr(_audit_context, 'context'):
        return None
    return _audit_context.context

class AuditContextMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, 'user', None)
        is_authenticated = bool(user and user.is_authenticated)
        session = getattr(request, 'session', None)
        has_session_cookie = bool(getattr(request, 'COOKIES', None) and 'sessionid' in request.COOKIES)
        session_key = getattr(session, 'session_key', '') or '' if (session is not None and has_session_cookie) else ''
        impersonation_log_id = (
            session.get('impersonation_log_id')
            if (session is not None and has_session_cookie)
            else None
        )

        # Build context
        context = {
            'request_id': str(uuid.uuid4()),
            'user': user if is_authenticated else None,
            'company': getattr(user, 'company', None) if is_authenticated else None,
            'ip_address': self._get_client_ip(request),
            'user_agent': request.META.get('HTTP_USER_AGENT', ''),
            'session_id': session_key,
            'impersonation_log_id': impersonation_log_id,
        }

        # Try to parse basic device info from User-Agent
        ua = context['user_agent'].lower()
        if 'windows' in ua:
            context['os'] = 'Windows'
        elif 'mac' in ua:
            context['os'] = 'macOS'
        elif 'linux' in ua:
            context['os'] = 'Linux'
        elif 'android' in ua:
            context['os'] = 'Android'
        elif 'iphone' in ua or 'ipad' in ua:
            context['os'] = 'iOS'
        else:
            context['os'] = 'Unknown'

        if 'mobile' in ua:
            context['device'] = 'Mobile'
        else:
            context['device'] = 'Desktop'

        if 'chrome' in ua:
            context['browser'] = 'Chrome'
        elif 'firefox' in ua:
            context['browser'] = 'Firefox'
        elif 'safari' in ua:
            context['browser'] = 'Safari'
        elif 'edge' in ua:
            context['browser'] = 'Edge'
        else:
            context['browser'] = 'Unknown'

        _audit_context.context = context

        response = self.get_response(request)

        # Cleanup
        if hasattr(_audit_context, 'context'):
            del _audit_context.context

        return response

    def _get_client_ip(self, request):
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            ip = x_forwarded_for.split(',')[0].strip()
        else:
            ip = request.META.get('REMOTE_ADDR')
        return ip
