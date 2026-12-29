document.addEventListener("DOMContentLoaded", () => {
  const statusMessage = document.getElementById("status-message");

  if (statusMessage) {
    statusMessage.textContent = "Application initialized successfully.";
  }
});
