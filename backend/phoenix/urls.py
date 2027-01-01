from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.auth.views import LogoutView
from django.urls import path

from deliveries import cancellations, reviews, location, customers, dashboard, payments, notifications, portal, views

urlpatterns = [
    path('', views.home),
    path('customer/', customers.home, name='customer-home'),
    path('customer/login/', customers.auth, name='customer-login'),
    path('customer/register/', customers.auth, {'mode': 'register'}, name='customer-register'),
    path('customer/password/', customers.auth, {'mode': 'password'}, name='customer-password'),
    path('customer/logout/', customers.sign_out, name='customer-logout'),
    path('customer/history/', customers.history),
    path('customer/cancel/', cancellations.cancel),
    path('dashboard/delivery/<int:pk>/refund/', cancellations.manage),
    path('customer/reviews/', reviews.submit),
    path('dashboard/reviews/<int:pk>/', reviews.moderate),
    path('dashboard/delivery/<int:pk>/customer/', customers.link),
    path('rider/', portal.home, name='rider-home'),
    path('rider/login/', portal.RiderLogin.as_view(), name='rider-login'),
    path('rider/logout/', portal.sign_out, name='rider-logout'),
    path('rider/password/', portal.password, name='rider-password'),
    path('rider/notifications/', notifications.rider_inbox),
    path('dashboard/notifications/', notifications.staff_inbox),
    path('rider/jobs/', portal.jobs),
    path('rider/jobs/<int:pk>/status/', portal.advance),
    path('dashboard/riders/<int:pk>/access/', portal.manage_access),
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
    path('rider/csrf/', views.csrf),
    path('dashboard/csrf/', views.csrf),
    path('api/deliveries/', views.book),
    path('api/track/', views.track),
    path('api/location/', location.locate),
    path('rider/jobs/<int:pk>/location/', location.publish),
    path('api/payments/', payments.customer),
    path('api/payments/return/', payments.returned),
    path('api/payments/webhook/', payments.webhook),
    path('dashboard/delivery/<int:pk>/payment/', payments.manage),
    path('api/fare/', views.estimate),
    path('api/areas/', views.fare_areas),
    path('dashboard/pricing/', dashboard.update_rates),
]

# Serve only the generated frontend folders in local development.
for directory in ('assets', 'images'):
    urlpatterns += static(f'/{directory}/', document_root=settings.DIST / directory)
