from django.test import SimpleTestCase


class SpaAuthRouteTests(SimpleTestCase):
    def test_login_route_serves_spa(self):
        response = self.client.get("/login/", HTTP_HOST="localhost")

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, '<div id="root"></div>', html=True)

    def test_registration_route_serves_spa(self):
        response = self.client.get("/register/", HTTP_HOST="localhost")

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, '<div id="root"></div>', html=True)
