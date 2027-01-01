"""Customer submissions, staff moderation and approved rider feedback."""
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_POST

from .customers import account
from .dashboard import actor_name, staff_api
from .models import Delivery, Review, Status
from .riders import rider_permissions
from .views import error, parse_request


@never_cache
@require_POST
@transaction.atomic
def submit(request):
    owner = account(request.user)
    if not owner:
        return error('Sign in as the booking customer.', 401)
    data = parse_request(request, 25)
    if isinstance(data, HttpResponse):
        return data
    if data.keys() - {'number', 'stars', 'comment'}:
        return error('Unexpected review field.')
    stars = data.get('stars')
    comment = data.get('comment', '').strip()
    if stars not in ('1', '2', '3', '4', '5'):
        return error('Choose a rating from 1 to 5 stars.')
    if len(comment) > 500 or '\x00' in comment:
        return error('Use up to 500 characters of plain text.')
    order = Delivery.objects.select_for_update().filter(
        customer=owner, number=data.get('number', ''), status=Status.DELIVERED,
        rider__isnull=False,
    ).first()
    if not order:
        return error('This delivery is not available for review.', 404)
    # Exact retries are safe when the browser missed the first response.
    review, created = Review.objects.get_or_create(
        delivery=order, defaults={'stars': int(stars), 'comment': comment})
    if review.stars != int(stars) or review.comment != comment:
        return error('Already reviewed. Reopen this delivery to see your rating.', 409)
    return JsonResponse({'stars': review.stars, 'comment': review.comment,
                         'state': review.state}, status=201 if created else 200)


def permissions(user):
    change = user.has_perm('deliveries.change_review')
    view = rider_permissions(user)['seeRiders'] and (change or user.has_perm('deliveries.view_review'))
    return {'seeReviews': view, 'moderateReviews': view and change}


def workspace(data):
    reviews = Review.objects.select_related('delivery__rider', 'moderated_by')
    term = data.get('q', '').strip()[:100]
    if term:
        reviews = reviews.filter(Q(delivery__number__icontains=term)
                                 | Q(delivery__rider__name__icontains=term)
                                 | Q(comment__icontains=term))
    stars = data.get('stars')
    if stars in ('1', '2', '3', '4', '5'):
        reviews = reviews.filter(stars=int(stars))
    counts = dict(reviews.order_by().values('state').annotate(n=Count('pk')).values_list('state', 'n'))
    if data.get('status') in Review.State.values:
        reviews = reviews.filter(state=data['status'])
    page = Paginator(reviews, 10).get_page(data.get('page', '1')[:8])
    return {
        'reviewCounts': counts,
        'rows': [{
            'id': row.pk, 'number': row.delivery.number, 'delivery': row.delivery_id,
            'rider': row.delivery.rider.name if row.delivery.rider_id else 'No rider',
            'stars': row.stars, 'comment': row.comment, 'state': row.state,
            'revision': row.revision, 'created': row.created_at,
            'moderated': row.moderated_at,
            'moderator': actor_name(row.moderated_by) if row.moderated_by else '',
        } for row in page],
        'page': page.number, 'pages': page.paginator.num_pages, 'total': page.paginator.count,
    }


@staff_api
@require_POST
@transaction.atomic
def moderate(request, pk):
    if not permissions(request.user)['moderateReviews']:
        return error('You cannot moderate rider reviews.', 403)
    data = parse_request(request, 60)
    if isinstance(data, HttpResponse):
        return data
    if set(data) != {'state', 'revision'} or data['state'] not in (
            Review.State.APPROVED, Review.State.HIDDEN):
        return error('Choose Approve or Hide.')
    row = Review.objects.select_for_update().filter(pk=pk).first()
    if not row:
        return error('Review unavailable.', 404)
    if data['revision'] != str(row.revision):
        return error('Another moderator updated this review. Refresh and try again.', 409)
    if row.state != data['state']:
        row.state = data['state']
        row.moderated_by = request.user
        row.moderated_at = timezone.now()
        row.revision += 1
        row.save(update_fields=['state', 'moderated_by', 'moderated_at', 'revision'])
    return JsonResponse({'state': row.state})


def performance(rider):
    # Never include names, tracking numbers, routes or customer IDs in rider feedback.
    reviews = Review.objects.filter(delivery__rider=rider, delivery__status=Status.DELIVERED,
                                    state=Review.State.APPROVED)
    bins = dict(reviews.order_by().values('stars').annotate(n=Count('pk')).values_list('stars', 'n'))
    count = sum(bins.values())
    total = sum(stars * n for stars, n in bins.items())
    return {
        'average': round(total / count, 2) if count else None, 'count': count,
        'distribution': [bins.get(stars, 0) for stars in range(5, 0, -1)],
        'comments': list(reviews.exclude(comment='').values('stars', 'comment')[:5]),
    }
