from django.db import models
from django.contrib.auth.models import User

class Task(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    title = models.CharField(max_length=255)
    priority = models.CharField(max_length=20, default='Medium')  # High, Medium, Low
    is_completed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title

class ChatHistory(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    feature_type = models.CharField(max_length=50, default='Chat')  # Chat, Summary, Content, DocQA
    user_prompt = models.TextField()
    ai_response = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.feature_type} - {self.user.username}"

class Prompt(models.Model):
    title = models.CharField(max_length=100)
    category = models.CharField(max_length=50)
    prompt_text = models.TextField()

    def __str__(self):
        return self.title