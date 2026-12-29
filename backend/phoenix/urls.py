from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.auth.views import LogoutView
from django.urls import path

from deliveries import dashboard, views

urlpatterns = [
    path('', views.home),
    path('dashboard/', dashboard.dashboard, name='dispatch'),
    path('dashboard/login/', dashboard.DispatchLogin.as_view(), name='dispatch-login'),
    path('dashboard/logout/', LogoutView.as_view(next_page='dispatch-login'), name='dispatch-logout'),
    path('dashboard/data/', dashboard.workspace),
    path('dashboard/riders/', dashboard.fleet),
    path('dashboard/riders/create/', dashboard.save_rider),
    path('dashboard/riders/<int:pk>/', dashboard.save_rider),
    path('dashboard/delivery/<int:pk>/rider/', dashboard.assign_rider),
    path('dashboard/create/', dashboard.create),
    path('dashboard/delivery/<int:pk>/', dashboard.delivery),
    path('dashboard/delivery/<int:pk>/status/', dashboard.change_status),
    path('admin/', admin.site.urls),
    path('api/csrf/', views.csrf),
    path('api/deliveries/', views.book),
    path('api/track/', views.track),
]

# Serve only the generated frontend folders in local development.
for directory in ('assets', 'images'):
    urlpatterns += static(f'/{directory}/', document_root=settings.DIST / directory)
