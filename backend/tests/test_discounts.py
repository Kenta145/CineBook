from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest

from conftest import Account  # first: it makes cinebook importable
from cinebook import clock
from test_bookings import answer, hold


def create(admin, code="DIWALI20", **fields):
    return admin.post("/api/admin/discounts", json={"code": code, "percent": 20, **fields})


def pay(account, screening_id, code="DIWALI20"):
    return account.post("/api/payments", json={"screening_id": screening_id, "code": code})


def check(account, screening_id, code="DIWALI20"):
    return account.post("/api/discounts/check", json={"screening_id": screening_id, "code": code})


def buy(account, screening_id, *seats, code="DIWALI20"):
    hold(account, screening_id, *seats)
    payment = pay(account, screening_id, code)
    return answer(account, payment.json["reference"]) if payment.status_code == 201 else payment


def day(offset):
    # India's date, which is what codes follow.
    return (clock.now() + timedelta(days=offset)).strftime("%Y-%m-%d")


def test_percent_discount_from_checkout_to_ticket(admin, user, screening_id):
    assert create(admin).status_code == 201
    hold(user, screening_id, "A1", "A2")
    assert check(user, screening_id, " diwali20 ").json == {"code": "DIWALI20", "discount": "100.00", "total": "400.00"}
    payment = pay(user, screening_id).json
    assert (payment["amount"], payment["discount"], payment["discount_code"]) == ("400.00", "100.00", "DIWALI20")
    ticket = answer(user, payment["reference"]).json
    assert (ticket["total"], ticket["discount"]) == ("400.00", "100.00")
    assert ticket["seat_details"][0]["price"] == "250.00"


def test_fixed_discount_always_leaves_something_to_pay(admin, user, screening_id):
    create(admin, "BIG", percent=None, amount="1000")
    hold(user, screening_id, "A1")
    assert check(user, screening_id, "BIG").json == {"code": "BIG", "discount": "249.00", "total": "1.00"}


def test_without_a_code_nothing_changes(user, screening_id):
    hold(user, screening_id, "A1")
    payment = user.post("/api/payments", json={"screening_id": screening_id}).json
    assert (payment["amount"], payment["discount"], payment["discount_code"]) == ("250.00", "0.00", None)


@pytest.mark.parametrize(
    "fields,word",
    [({"starts_on": day(1), "ends_on": day(5)}, "not started"), ({"ends_on": day(-1)}, "ended"), ({"max_uses": 0}, None)],
)
def test_dates_are_respected(admin, user, screening_id, fields, word):
    created = create(admin, **fields)
    if word is None:
        assert created.status_code == 400
        return
    hold(user, screening_id, "A1")
    for response in (check(user, screening_id), pay(user, screening_id)):
        assert response.status_code == 409
        assert word in response.json["error"]


def test_code_works_on_its_last_day(admin, user, screening_id):
    create(admin, starts_on=day(0), ends_on=day(0))
    assert buy(user, screening_id, "A1").status_code == 201


def test_unknown_or_switched_off_code(admin, user, screening_id):
    discount_id = create(admin).json["discount_id"]
    hold(user, screening_id, "A1")
    assert check(user, screening_id, "NOPE").status_code == 404
    assert admin.put(f"/api/admin/discounts/{discount_id}", json={"active": False}).status_code == 200
    assert check(user, screening_id).status_code == 404
    admin.put(f"/api/admin/discounts/{discount_id}", json={"active": True})
    assert check(user, screening_id).status_code == 200


def test_checking_needs_held_seats(admin, user, screening_id):
    create(admin)
    assert check(user, screening_id).status_code == 409


def test_once_per_customer_until_refunded(admin, user, screening_id):
    create(admin)
    ticket = buy(user, screening_id, "A1").json["reference"]
    assert buy(user, screening_id, "A2").status_code == 409
    user.delete(f"/api/bookings/{ticket}")
    assert user.get("/api/user/refunds").json[0]["amount"] == "200.00"
    assert buy(user, screening_id, "A2").status_code == 201


def test_starting_again_replaces_the_first_payment(admin, user, screening_id):
    create(admin)
    hold(user, screening_id, "A1")
    first = pay(user, screening_id).json["reference"]
    second = pay(user, screening_id).json["reference"]
    assert answer(user, first).status_code == 409
    assert answer(user, second).status_code == 201


def test_limit_holds_when_many_pay_at_once(app, admin, screening_id):
    create(admin, max_uses=3)
    crowd = [Account(app, "user", f"fan{n}") for n in range(8)]
    for number, fan in enumerate(crowd):
        hold(fan, screening_id, f"A{number + 1}")
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda fan: pay(fan, screening_id).status_code, crowd))
    assert sorted(codes) == [201] * 3 + [409] * 5


def test_abandoned_payment_gives_its_use_back(app, admin, user, db, screening_id):
    create(admin, max_uses=1)
    hold(user, screening_id, "A1")
    abandoned = pay(user, screening_id).json["reference"]
    other = Account(app, "user", "ravi")
    assert buy(other, screening_id, "A2").status_code == 409
    db.execute("UPDATE payments SET created_at = created_at - INTERVAL 16 MINUTE")
    assert buy(other, screening_id, "A2").status_code == 201
    late = answer(user, abandoned)
    assert (late.status_code, "expired" in late.json["error"]) == (409, True)


@pytest.mark.parametrize(
    "fields",
    [
        {"code": "a"}, {"code": "HAS SPACE"}, {"code": ""}, {"percent": 0}, {"percent": 100}, {"percent": None},
        {"amount": "50"}, {"percent": None, "amount": "-5"}, {"starts_on": day(3), "ends_on": day(1)}, {"max_uses": "x"},
    ],
)
def test_bad_discounts_are_rejected(admin, fields):
    assert create(admin, **fields).status_code == 400


def test_codes_are_unique_in_any_case(admin):
    create(admin)
    assert create(admin, "diwali20").status_code == 409


def test_list_shows_uses_and_cost(admin, user, screening_id):
    create(admin, max_uses=5)
    buy(user, screening_id, "A1", "A2")
    [listed] = admin.get("/api/admin/discounts").json
    assert (listed["code"], listed["percent"], listed["uses"], listed["given"]) == ("DIWALI20", 20, 1, "100.00")
    assert (listed["max_uses"], listed["active"]) == (5, True)


def test_reports_count_what_was_paid(admin, agency, user, screening_id):
    create(admin)
    buy(user, screening_id, "A1", "A2")
    report = agency.get("/api/agency/sales").json
    assert report["revenue"] == report["categories"][0]["revenue"] == report["movies"][0]["revenue"] == "400.00"
    assert admin.get("/api/admin/report").json["discounts"] == "100.00"
