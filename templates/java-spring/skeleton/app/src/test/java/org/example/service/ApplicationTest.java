package org.example.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import org.junit.jupiter.api.Test;

class ApplicationTest {
  @Test
  void healthEndpointReturnsOk() {
    Application app = new Application();
    assertEquals("ok", app.healthz().get("status"));
  }
}
