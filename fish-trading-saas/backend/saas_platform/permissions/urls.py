from django.urls import path
from .views import RoleListView, RoleDetailView, PermissionCheckView, PermissionRegistryView

urlpatterns = [
    path('registry/', PermissionRegistryView.as_view(), name='permission-registry'),
    path('roles/', RoleListView.as_view(), name='permission-role-list'),
    path('roles/<str:role_name>/', RoleDetailView.as_view(), name='permission-role-detail'),
    path('check/', PermissionCheckView.as_view(), name='permission-check'),
]
