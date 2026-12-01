from django.urls import path
from . import views

urlpatterns = [
    path('register/', views.register_user),
    path('login/', views.login_user),
    path('ai-ask/', views.ai_ask),
    path('history/<int:user_id>/', views.get_history),
    path('tasks/<int:user_id>/', views.tasks_list),
    path('task/<int:task_id>/', views.task_detail),
    path('tasks/prioritize/<int:user_id>/', views.ai_prioritize_tasks),
    path('doc-qa/', views.doc_qa),
    path('prompts/', views.prompt_library),
    path('history/delete/<int:history_id>/', views.delete_history),
]