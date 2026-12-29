from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path

from deliveries import views

urlpatterns = [
    path('', views.home),
    path('admin/', admin.site.urls),
    path('api/csrf/', views.csrf),
    path('api/deliveries/', views.book),
    path('api/track/', views.track),
]

# Serve only the generated frontend folders in local development.
for directory in ('assets', 'images'):
    urlpatterns += static(f'/{directory}/', document_root=settings.DIST / directory)
